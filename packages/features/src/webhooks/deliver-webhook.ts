import { and, eq } from "drizzle-orm";
import { JOB_MAX_RETRIES, type JobDeps } from "../jobs";
import { SIMULATOR } from "./domain";
import { webhookSigner } from "./signing";
import {
  webhookDeliveries as deliveries,
  webhookEndpoints as endpoints,
} from "./webhooks.schema";

/** Queue consumer. Only IDs travel through Queues. Resolve the current key and
 * deployment policy at send time, even on a retry after rotation or removal. */
export async function deliverWebhook(
  deps: Pick<JobDeps, "db" | "clock" | "app">,
  input: { workspaceId: string; deliveryId: string },
  deliveryAttempt: number,
  send: (url: string, options: RequestInit) => Promise<Response> = fetch
) {
  const where = and(
    eq(deliveries.id, input.deliveryId),
    eq(deliveries.workspaceId, input.workspaceId)
  );
  const [delivery] = await deps.db
    .select({ row: deliveries, endpoint: endpoints })
    .from(deliveries)
    .innerJoin(
      endpoints,
      and(
        eq(endpoints.id, deliveries.endpointId),
        eq(endpoints.workspaceId, deliveries.workspaceId)
      )
    )
    .where(where);
  if (!delivery || !["queued", "retrying"].includes(delivery.row.status))
    return;
  const { row, endpoint } = delivery;
  const attempts = Math.max(deliveryAttempt, row.attempts + 1);
  if (
    endpoint.url !== SIMULATOR &&
    !deps.app.webhookUrls?.includes(endpoint.url)
  ) {
    await deps.db
      .update(deliveries)
      .set({
        attempts,
        status: "failed",
        httpStatus: null,
        completedAt: deps.clock.now(),
      })
      .where(where);
    return;
  }
  const body = JSON.stringify({
    id: row.eventId,
    type: row.event,
    workspaceId: row.workspaceId,
    timestamp: row.occurredAt.toISOString(),
    data: row.noteId ? { noteId: row.noteId } : {},
  });
  const signer = await webhookSigner(deps.app.secret, endpoint);
  const headers = await signer.headers(row.eventId, deps.clock.now(), body);
  if (endpoint.url === SIMULATOR) {
    await deps.db
      .update(deliveries)
      .set({ attempts, status: "simulated", completedAt: deps.clock.now() })
      .where(where);
    return;
  }
  let httpStatus: number | null = null;
  try {
    const response = await send(endpoint.url, {
      method: "POST",
      redirect: "manual",
      headers,
      body,
      signal: AbortSignal.timeout(8000),
    });
    httpStatus = response.status;
    await response.body?.cancel().catch(() => {});
  } catch {
    // Network errors may include a URL. Never put receiver data in the job log.
  }
  const delivered =
    httpStatus !== null && httpStatus >= 200 && httpStatus < 300;
  await deps.db
    .update(deliveries)
    .set({
      attempts,
      httpStatus,
      completedAt:
        delivered || attempts > JOB_MAX_RETRIES ? deps.clock.now() : null,
      status: delivered
        ? "delivered"
        : attempts > JOB_MAX_RETRIES
          ? "failed"
          : "retrying",
    })
    .where(where);
  if (!delivered) throw new Error("Webhook delivery failed");
}
