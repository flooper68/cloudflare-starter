import { and, eq } from "drizzle-orm";
import { recordAuditEvent } from "../audit";
import type { Database } from "../database";
import {
  type Clock,
  DomainError,
  type Ids,
  type RequestContext,
} from "../kernel";
import type { ErrorReporter, JobQueue } from "../platform";
import { type Actor, requirePermission } from "../workspaces";
import { dispatchWebhooks } from "./dispatch-webhooks";
import {
  webhookDeliveries as deliveries,
  webhookEndpoints as endpoints,
} from "./webhooks.schema";

/** A new delivery, keeping the original event ID and time on redelivery. */
export async function sendWebhook(
  deps: {
    db: Database;
    clock: Clock;
    ids: Ids;
    requestContext: RequestContext;
    jobQueue: JobQueue;
    errors: ErrorReporter;
  },
  actor: Actor,
  input: { endpointId: string } | { deliveryId: string }
) {
  requirePermission(actor, "webhooks.manage");
  if (deps.requestContext.impersonatorUserId)
    throw new DomainError("forbidden", "End impersonation first.");
  const { workspaceId } = actor;
  const id = deps.ids.uuid();
  const now = deps.clock.now();
  const [original] =
    "deliveryId" in input
      ? await deps.db
          .select()
          .from(deliveries)
          .where(
            and(
              eq(deliveries.workspaceId, workspaceId),
              eq(deliveries.id, input.deliveryId)
            )
          )
      : [];
  if ("deliveryId" in input && !original)
    throw new DomainError("not_found", "Delivery not found.");
  if (original && ["queued", "retrying"].includes(original.status))
    throw new DomainError("conflict", "Delivery is still in progress.");
  const endpointId =
    "endpointId" in input ? input.endpointId : original?.endpointId;
  if (!endpointId) throw new DomainError("not_found", "Endpoint not found.");
  const [endpoint] = await deps.db
    .select({ id: endpoints.id })
    .from(endpoints)
    .where(
      and(eq(endpoints.workspaceId, workspaceId), eq(endpoints.id, endpointId))
    );
  if (!endpoint) throw new DomainError("not_found", "Endpoint not found.");
  await deps.db.batch([
    deps.db.insert(deliveries).values({
      id,
      workspaceId,
      endpointId,
      event: original?.event ?? "webhook.test",
      eventId: original?.eventId ?? deps.ids.uuid(),
      noteId: original?.noteId ?? null,
      occurredAt: original?.occurredAt ?? now,
      createdAt: now,
    }),
    recordAuditEvent.statement(deps, deps.requestContext, {
      action: "webhook.requested",
      actor: { kind: "user", userId: actor.userId },
      workspaceId,
      target: { type: "webhook", id: endpointId },
      metadata: { operation: original ? "redeliver" : "test", deliveryId: id },
    }),
  ]);
  await dispatchWebhooks(deps, [{ workspaceId, id }]);
  return { id };
}
