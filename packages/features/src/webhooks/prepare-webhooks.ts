import { sql } from "drizzle-orm";
import type { Database } from "../database";
import type { Ids } from "../kernel";
import type { Actor } from "../workspaces";
import type { WebhookEvent } from "./domain";
import { webhookDeliveries } from "./webhooks.schema";

/**
 * Immediately follows the matching audit insert. SQLite changes() is
 * zero when the guarded update did not write its event. Recording the outbox here leaves no gap
 * between committing a note and recording its event, even if the queue is down.
 */
export function prepareWebhooks(
  deps: { db: Database; ids: Ids },
  actor: Actor,
  event: WebhookEvent,
  noteId: string,
  now: Date
) {
  const eventId = deps.ids.uuid();
  const ms = now.getTime();
  return deps.db
    .insert(webhookDeliveries)
    .select(sql`
 SELECT ${eventId} || '.' || id, workspace_id, id, ${eventId}, ${event}, ${noteId}, ${ms}, ${ms}, 'queued', 0, NULL, NULL
 FROM webhook_endpoints
 WHERE workspace_id=${actor.workspaceId} AND changes()>0 AND EXISTS (SELECT 1 FROM json_each(events) WHERE value=${event})
 `)
    .returning({
      id: webhookDeliveries.id,
      workspaceId: webhookDeliveries.workspaceId,
    });
}
