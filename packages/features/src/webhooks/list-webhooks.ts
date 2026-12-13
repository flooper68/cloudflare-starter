import { desc, eq } from "drizzle-orm";
import type { Database } from "../database";
import { type Actor, requirePermission } from "../workspaces";
import { SIMULATOR } from "./domain";
import {
  webhookDeliveries as deliveries,
  webhookEndpoints as endpoints,
} from "./webhooks.schema";

export async function listWebhooks(
  deps: { db: Database; config: { OUTGOING_WEBHOOK_URLS?: readonly string[] } },
  actor: Actor
) {
  requirePermission(actor, "webhooks.manage");
  const [subscriptions, history] = await deps.db.batch([
    deps.db
      .select({
        id: endpoints.id,
        url: endpoints.url,
        events: endpoints.events,
      })
      .from(endpoints)
      .where(eq(endpoints.workspaceId, actor.workspaceId))
      .orderBy(desc(endpoints.createdAt)),
    deps.db
      .select()
      .from(deliveries)
      .where(eq(deliveries.workspaceId, actor.workspaceId))
      .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
      .limit(50),
  ]);
  return {
    simulator: SIMULATOR,
    receivers: [SIMULATOR, ...(deps.config.OUTGOING_WEBHOOK_URLS ?? [])],
    subscriptions,
    deliveries: history.map(({ completedAt: _completedAt, ...row }) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      occurredAt: row.occurredAt.toISOString(),
    })),
  };
}
