import {
  type CronDeps,
  createCronCatalog,
  createMemoryErrorReporter,
  createMemoryJobQueue,
  createMemoryLogger,
  createMemoryMetrics,
  createMemoryTracer,
  cronCatalog,
  noopEmail,
  noopFeatureFlags,
  noopHumanVerifier,
  noopProductAnalytics,
  noopRateLimiter,
} from "@cloudflare-starter/features";
import { describe, expect, it, vi } from "vitest";

import { runScheduled } from "./cron";
import type { Platform } from "./platform";

function memoryPlatform() {
  const logger = createMemoryLogger();
  const errors = createMemoryErrorReporter();
  const jobQueue = createMemoryJobQueue();
  const metrics = createMemoryMetrics();
  const tracer = createMemoryTracer();
  const platform: Platform = {
    logger,
    errors,
    jobQueue,
    metrics,
    tracer,
    storageReconcile: "off",
    demo: { mode: "off" },
    cspMode: "enforce",
    email: noopEmail,
    flags: noopFeatureFlags,
    flagStore: null,
    release: "v-test",
    environment: "staging",
    rateLimiter: noopRateLimiter,
    humanVerifier: noopHumanVerifier,
    turnstile: null,
    qaBypass: null,
    productAnalytics: () => noopProductAnalytics,
    webAnalytics: null,
  };
  return { platform, logger, errors, jobQueue, metrics, tracer };
}

const controller = (cron: string) => ({
  cron,
  scheduledTime: Date.parse("2026-10-28T03:17:00.000Z"),
});

describe("cron handler", () => {
  it("privacy.purge-exports runs hourly with the scheduled cutoff", async () => {
    const { platform, jobQueue } = memoryPlatform();
    await runScheduled(controller("17 * * * *"), platform);
    expect(jobQueue.sent.map((x) => x.envelope)).toEqual([
      expect.objectContaining({ type: "files.retry-cleanup", data: {} }),
      expect.objectContaining({
        type: "privacy.purge-exports",
        data: { asOf: "2026-10-28T03:17:00.000Z" },
      }),
      expect.objectContaining({ type: "webhooks.maintain", data: {} }),
    ]);
  });
  it("storage.reconcile enqueues the explicit report or delete mode and off enqueues nothing", async () => {
    for (const mode of ["off", "report", "delete"] as const) {
      const { platform, jobQueue } = memoryPlatform();
      await runScheduled(controller("17 3 * * *"), {
        ...platform,
        storageReconcile: mode,
      });
      const scans = jobQueue.sent.filter(
        (x) => x.envelope.type === "storage.reconcile"
      );
      expect(scans).toHaveLength(mode === "off" ? 0 : 1);
      if (mode !== "off")
        expect(scans[0]?.envelope.data).toMatchObject({
          mode,
          trigger: "scheduled",
          prefix: "workspaces/",
          asOf: "2026-10-28T03:17:00.000Z",
        });
    }
  });
  it("demo.enforce-retention enqueues the first batch as of the run with DEMO_MODE=on and nothing with off", async () => {
    for (const demo of [
      { mode: "off" as const },
      {
        mode: "on" as const,
        retentionDays: 7,
        sampleData: true,
        protectedEmails: [],
      },
    ]) {
      const { platform, jobQueue } = memoryPlatform();
      await runScheduled(controller("17 3 * * *"), { ...platform, demo });
      const runs = jobQueue.sent.filter(
        (x) => x.envelope.type === "demo.enforce-retention"
      );
      expect(runs.map((x) => x.envelope.data)).toEqual(
        demo.mode === "on"
          ? [{ asOf: "2026-10-28T03:17:00.000Z", batch: 0 }]
          : []
      );
    }
  });
  it("the daily schedule runs audit.purge-events, jobs.purge-idempotency-keys, billing.expire-trials, notifications.purge, qa-outbox.purge and trash.purge-expired, each in a new trace", async () => {
    const { platform, logger, jobQueue } = memoryPlatform();
    expect(
      cronCatalog.filter((e) => e.schedule === "17 3 * * *").map((e) => e.name)
    ).toEqual([
      "audit.purge-events",
      "jobs.purge-idempotency-keys",
      "billing.expire-trials",
      "notifications.purge",
      "qa-outbox.purge",
      "trash.purge-expired",
      "demo.enforce-retention",
      "storage.reconcile",
      "container-runs.purge",
    ]);

    await runScheduled(controller("17 3 * * *"), platform);
    await runScheduled(controller("17 3 * * *"), platform);

    expect(jobQueue.sent.map((sent) => sent.envelope)).toEqual([
      expect.objectContaining({
        type: "audit.purge-events",
        source: "/staging/cron",
        data: { asOf: "2026-10-28T03:17:00.000Z" },
      }),
      expect.objectContaining({
        type: "jobs.purge-idempotency-keys",
        source: "/staging/cron",
        data: {},
      }),
      expect.objectContaining({
        type: "billing.expire-trials",
        source: "/staging/cron",
        data: { asOf: "2026-10-28T03:17:00.000Z" },
      }),
      expect.objectContaining({
        type: "notifications.purge",
        source: "/staging/cron",
        data: { asOf: "2026-10-28T03:17:00.000Z" },
      }),
      expect.objectContaining({
        type: "qa-outbox.purge",
        source: "/staging/cron",
        data: { asOf: "2026-10-28T03:17:00.000Z" },
      }),
      expect.objectContaining({
        type: "trash.purge-expired",
        data: { asOf: "2026-10-28T03:17:00.000Z" },
      }),
      expect.objectContaining({
        type: "container-runs.purge",
        data: { asOf: "2026-10-28T03:17:00.000Z" },
      }),
      expect.objectContaining({ type: "audit.purge-events" }),
      expect.objectContaining({ type: "jobs.purge-idempotency-keys" }),
      expect.objectContaining({ type: "billing.expire-trials" }),
      expect.objectContaining({ type: "notifications.purge" }),
      expect.objectContaining({ type: "qa-outbox.purge" }),
      expect.objectContaining({ type: "trash.purge-expired" }),
      expect.objectContaining({ type: "container-runs.purge" }),
    ]);
    const traces = jobQueue.sent.map(
      (sent) => sent.envelope.traceparent?.split("-")[1]
    );
    // One trace per enqueued job, however many entries the schedule has.
    expect(new Set(traces).size).toBe(traces.length);
    expect(logger.records[1]).toMatchObject({
      body: "cron.completed",
      trace_id: traces[1],
      attributes: {
        "app.request.source": "cron",
        "app.cron.name": "jobs.purge-idempotency-keys",
        "app.cron.schedule": "17 3 * * *",
        "app.cron.scheduled_time": "2026-10-28T03:17:00.000Z",
      },
    });
  });

  it("the digest schedule (08:00 UTC) runs notifications.plan-digests with the run's time", async () => {
    const { platform, jobQueue } = memoryPlatform();
    expect(
      cronCatalog.filter((e) => e.schedule === "0 8 * * *").map((e) => e.name)
    ).toEqual(["notifications.plan-digests"]);
    await runScheduled(
      {
        cron: "0 8 * * *",
        scheduledTime: Date.parse("2026-10-28T08:00:00.000Z"),
      },
      platform
    );
    expect(jobQueue.sent.map((sent) => sent.envelope)).toEqual([
      expect.objectContaining({
        type: "notifications.plan-digests",
        data: { asOf: "2026-10-28T08:00:00.000Z" },
      }),
    ]);
  });

  it("runs every entry of the schedule; reports a failing one and fails the run", async () => {
    const { platform, errors } = memoryPlatform();
    const ran = vi.fn().mockResolvedValue(undefined);
    const catalog = createCronCatalog<CronDeps>([
      {
        name: "reports.broken",
        schedule: "0 6 * * 1",
        run: async () => {
          throw new Error("queue unavailable");
        },
      },
      { name: "reports.weekly", schedule: "0 6 * * 1", run: ran },
      { name: "reports.daily", schedule: "0 6 * * *", run: ran },
    ]);

    await expect(
      runScheduled(controller("0 6 * * 1"), platform, catalog)
    ).rejects.toThrow('1 cron entry failed for "0 6 * * 1"');

    expect(ran).toHaveBeenCalledOnce();
    expect(errors.captured).toEqual([
      expect.objectContaining({
        context: expect.objectContaining({ source: "cron" }),
        extra: expect.objectContaining({
          "app.cron.name": "reports.broken",
          "app.cron.schedule": "0 6 * * 1",
        }),
      }),
    ]);
  });

  it("reports a trigger that no entry handles", async () => {
    const { platform, errors, metrics } = memoryPlatform();
    await expect(
      runScheduled(controller("*/5 * * * *"), platform)
    ).rejects.toThrow(/No cron catalog entry/);
    expect(errors.captured).toHaveLength(1);
    expect(metrics.exported).toEqual([
      expect.objectContaining({
        name: "app.cron.run.duration",
        attributes: {
          "app.cron.schedule": "*/5 * * * *",
          "error.type": "missing_catalog_entry",
        },
      }),
    ]);
  });

  it("makes each entry's run a span with the log's trace and span ids, and measures it, flushed per run", async () => {
    const { platform, logger, metrics, tracer } = memoryPlatform();
    await runScheduled(controller("17 3 * * *"), platform);

    expect(tracer.spans.map((span) => span.name)).toEqual([
      "cron audit.purge-events",
      "cron jobs.purge-idempotency-keys",
      "cron billing.expire-trials",
      "cron notifications.purge",
      "cron qa-outbox.purge",
      "cron trash.purge-expired",
      "cron demo.enforce-retention",
      "cron storage.reconcile",
      "cron container-runs.purge",
    ]);
    expect(tracer.spans[0]).toMatchObject({
      kind: "internal",
      trace_id: logger.records[0]?.trace_id,
      span_id: logger.records[0]?.span_id,
      status: { code: "unset" },
      attributes: {
        "app.cron.name": "audit.purge-events",
        "app.cron.schedule": "17 3 * * *",
      },
    });
    expect(metrics.exported).toEqual([
      expect.objectContaining({
        name: "app.cron.run.duration",
        attributes: {
          "app.cron.name": "audit.purge-events",
          "app.cron.schedule": "17 3 * * *",
        },
        count: 1,
      }),
      expect.objectContaining({
        attributes: {
          "app.cron.name": "jobs.purge-idempotency-keys",
          "app.cron.schedule": "17 3 * * *",
        },
      }),
      expect.objectContaining({
        attributes: {
          "app.cron.name": "billing.expire-trials",
          "app.cron.schedule": "17 3 * * *",
        },
      }),
      expect.objectContaining({
        attributes: {
          "app.cron.name": "notifications.purge",
          "app.cron.schedule": "17 3 * * *",
        },
      }),
      expect.objectContaining({
        attributes: {
          "app.cron.name": "qa-outbox.purge",
          "app.cron.schedule": "17 3 * * *",
        },
      }),
      expect.objectContaining({
        attributes: {
          "app.cron.name": "trash.purge-expired",
          "app.cron.schedule": "17 3 * * *",
        },
      }),
      expect.objectContaining({
        attributes: {
          "app.cron.name": "demo.enforce-retention",
          "app.cron.schedule": "17 3 * * *",
        },
      }),
      expect.objectContaining({
        attributes: {
          "app.cron.name": "storage.reconcile",
          "app.cron.schedule": "17 3 * * *",
        },
      }),
      expect.objectContaining({
        attributes: {
          "app.cron.name": "container-runs.purge",
          "app.cron.schedule": "17 3 * * *",
        },
      }),
    ]);
  });

  it("records a failing entry as an error span and with its error type", async () => {
    const { platform, metrics, tracer } = memoryPlatform();
    const catalog = createCronCatalog<CronDeps>([
      {
        name: "reports.broken",
        schedule: "0 6 * * 1",
        run: async () => {
          throw new RangeError("queue unavailable");
        },
      },
    ]);
    await expect(
      runScheduled(controller("0 6 * * 1"), platform, catalog)
    ).rejects.toThrow();
    expect(tracer.spans[0]).toMatchObject({
      status: { code: "error", message: "queue unavailable" },
      events: [{ name: "exception" }],
    });
    expect(metrics.exported[0]?.attributes).toEqual({
      "app.cron.name": "reports.broken",
      "app.cron.schedule": "0 6 * * 1",
      "error.type": "RangeError",
    });
  });
});
