import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { privacyFixture } from "../../test/privacy-fixtures";
import { buildDataExport } from "./build-data-export";
import { dataRequests } from "./privacy.schema";
import { purgeDataExports } from "./purge-data-exports";
import { requestDataExport } from "./request-data-export";

describe("purgeDataExports", () => {
  it("invalidates and deletes the archive after 24 hours", async () => {
    const { deps, person } = await privacyFixture();
    const r = await requestDataExport(deps, person.id);
    await buildDataExport(deps, { requestId: r.id, attempts: 1 });
    const [before] = await deps.db
      .select()
      .from(dataRequests)
      .where(eq(dataRequests.id, r.id));
    await purgeDataExports(deps, {
      asOf: new Date(deps.clock.now().getTime() + 86400000).toISOString(),
    });
    expect(await deps.bucket.head(before?.objectKey ?? "missing")).toBeNull();
    const [after] = await deps.db
      .select()
      .from(dataRequests)
      .where(eq(dataRequests.id, r.id));
    expect(after).toMatchObject({ status: "expired", objectKey: null });
  });
});

it.each(["queued", "building"] as const)(
  "repairs an interrupted %s request after the lease",
  async (status) => {
    const { deps, person } = await privacyFixture();
    const r = await requestDataExport(deps, person.id);
    const start = deps.clock.now().getTime();
    if (status === "building")
      await deps.db
        .update(dataRequests)
        .set({
          status,
          attemptId: "old",
          leaseUntil: new Date(start + 1200000),
        })
        .where(eq(dataRequests.id, r.id));
    const sweep = (ms: number) =>
      purgeDataExports(deps, { asOf: new Date(start + ms).toISOString() });
    await sweep(600000);
    expect(deps.jobQueue.sent).toHaveLength(1);
    await sweep(3600000);
    expect(deps.jobQueue.sent.at(1)?.envelope).toMatchObject({
      type: "privacy.build-export",
      data: { requestId: r.id },
    });
    const later = { ...deps, clock: { now: () => new Date(start + 3600000) } };
    await buildDataExport(later, { requestId: r.id, attempts: 1 });
    await buildDataExport(later, { requestId: r.id, attempts: 2 });
    expect(deps.notify).toHaveBeenCalledOnce();
    await requestDataExport(later, person.id);
  }
);

it("ends an expired sixth attempt even if repairs got fresh queue messages", async () => {
  const { deps, person } = await privacyFixture();
  const r = await requestDataExport(deps, person.id);
  await deps.db
    .update(dataRequests)
    .set({ status: "building", buildAttempts: 6, leaseUntil: deps.clock.now() })
    .where(eq(dataRequests.id, r.id));
  await purgeDataExports(deps, {
    asOf: new Date(deps.clock.now().getTime() + 1).toISOString(),
  });
  expect(deps.jobQueue.sent).toHaveLength(1);
  expect(
    (
      await deps.db.select().from(dataRequests).where(eq(dataRequests.id, r.id))
    )[0]?.status
  ).toBe("failed");
  await requestDataExport(deps, person.id);
});

it("keeps a failed cleanup target and continues to repair later requests", async () => {
  const { deps, person } = await privacyFixture();
  await deps.db.insert(dataRequests).values({
    id: "!cleanup",
    scope: "user",
    subjectId: person.id,
    userId: person.id,
    createdAt: deps.clock.now(),
    status: "failed",
    objectKey: "exports/old.zip",
  });
  const r = await requestDataExport(deps, person.id);
  const bucket = new Proxy(deps.bucket, {
    get() {
      return async () => {
        throw new Error("offline");
      };
    },
  });
  await purgeDataExports(
    { ...deps, bucket },
    { asOf: new Date(deps.clock.now().getTime() + 3600000).toISOString() }
  );
  expect(deps.errors.captured).toHaveLength(1);
  expect(
    deps.jobQueue.sent.slice(1).map((message) => message.envelope.data)
  ).toContainEqual({ requestId: r.id });
  expect(
    (
      await deps.db
        .select()
        .from(dataRequests)
        .where(eq(dataRequests.id, "!cleanup"))
    )[0]?.objectKey
  ).toBe("exports/old.zip");
});
