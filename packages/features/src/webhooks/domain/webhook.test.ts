import { describe, expect, it } from "vitest";
import {
  deliverWebhookJob,
  subscribeWebhookSchema,
  webhookReceivers,
} from "./webhook";

describe("webhook policies", () => {
  it("takes only canonical HTTPS receivers with public DNS names, no query or credentials", () => {
    expect(
      webhookReceivers.parse(
        "https://hooks.example.org/notes, https://example.com/events"
      )
    ).toHaveLength(2);
    for (const bad of [
      "http://hooks.example.org/events",
      "https://127.0.0.1/",
      "https://localhost/",
      "https://app.internal/",
      "https://example.com/path?token=a",
      "https://user@example.com/",
      "https://example.com:8888/",
      "https://example.com/#test",
      "invalid",
    ]) {
      expect(webhookReceivers.safeParse(bad).success, bad).toBe(false);
    }
  });
  it("limits event names and puts only IDs on the queue", () => {
    expect(
      subscribeWebhookSchema.safeParse({ url: "x", events: [] }).success
    ).toBe(false);
    expect(
      subscribeWebhookSchema.safeParse({
        url: "x",
        events: ["account.created"],
      }).success
    ).toBe(false);
    const payload = { deliveryId: "d", workspaceId: "ws" };
    expect(deliverWebhookJob.idempotencyKey?.(payload)).toBe("d");
    expect(
      deliverWebhookJob.payload.safeParse({ ...payload, secret: "x" }).success
    ).toBe(false);
  });
});
