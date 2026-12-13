import { z } from "zod";
import { defineJob } from "../../kernel";

export const WEBHOOK_EVENTS = ["note.created", "note.updated"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
export const SIMULATOR = "https://example.invalid/webhook";
export const subscribeWebhookSchema = z.object({
  url: z.string().max(512),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1).max(WEBHOOK_EVENTS.length),
});

// Operators approve exact, public receiver URLs. Never form a request from a
// user-supplied host, path, query or redirect. The simulator makes no request.
export const webhookReceivers = z
  .string()
  .transform((value) => value.split(",").map((url) => url.trim()))
  .pipe(
    z
      .array(
        z
          .url({ protocol: /^https$/ })
          .max(512)
          .refine((raw) => {
            let url: URL;
            try {
              url = new URL(raw);
            } catch {
              return false;
            }
            return (
              url.href === raw &&
              !url.port &&
              !url.username &&
              !url.password &&
              !url.search &&
              !url.hash &&
              !/[?#]/.test(raw) &&
              /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(url.hostname) &&
              !/\.(?:localhost|local|internal|test|invalid|lan|home|arpa)$/.test(
                url.hostname
              )
            );
          })
      )
      .max(5)
      .transform((urls) => [...new Set(urls)])
  );

export const deliverWebhookJob = defineJob({
  type: "webhooks.deliver",
  payload: z
    .object({
      workspaceId: z.string().min(1),
      deliveryId: z.string().min(1).max(100),
    })
    .strict(),
  idempotencyKey: (input) => input.deliveryId,
  backoff: { initialDelaySeconds: 15, maxDelaySeconds: 600, jitter: "equal" },
});
export const maintainWebhooksJob = defineJob({
  type: "webhooks.maintain",
  payload: z
    .object({
      after: z
        .object({ createdAt: z.number().int(), id: z.string().min(1) })
        .optional(),
    })
    .strict(),
  backoff: { initialDelaySeconds: 60, maxDelaySeconds: 600, jitter: "equal" },
});
