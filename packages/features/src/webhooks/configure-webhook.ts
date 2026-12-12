import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { recordAuditEvent } from "../audit";
import type { Database } from "../database";
import {
  type Clock,
  DomainError,
  type Ids,
  type RequestContext,
} from "../kernel";
import { type Actor, requirePermission } from "../workspaces";
import { SIMULATOR, subscribeWebhookSchema } from "./domain";
import { webhookSigner } from "./signing";
import { webhookEndpoints as endpoints } from "./webhooks.schema";

type Change =
  | { kind: "create"; input: z.infer<typeof subscribeWebhookSchema> }
  | { kind: "rotate" | "remove"; endpointId: string };

/** Creation and rotation return the new secret once to the owner's browser. */
export async function configureWebhook(
  deps: {
    db: Database;
    clock: Clock;
    ids: Ids;
    requestContext: RequestContext;
    config: {
      BETTER_AUTH_SECRET: string;
      OUTGOING_WEBHOOK_URLS?: readonly string[];
    };
  },
  actor: Actor,
  change: Change
) {
  requirePermission(actor, "webhooks.manage");
  if (deps.requestContext.impersonatorUserId)
    throw new DomainError("forbidden", "End impersonation first.");
  const workspaceId = actor.workspaceId;
  const id = change.kind === "create" ? deps.ids.uuid() : change.endpointId;
  const keyVersion = deps.ids.uuid();
  const where = and(
    eq(endpoints.workspaceId, workspaceId),
    eq(endpoints.id, id)
  );
  if (change.kind === "create") {
    const { url, events } = subscribeWebhookSchema.parse(change.input);
    if (
      url !== SIMULATOR &&
      !deps.config.OUTGOING_WEBHOOK_URLS?.includes(url)
    ) {
      throw new DomainError("invalid_input", "Select an approved receiver.");
    }
    const [created] = await deps.db
      .insert(endpoints)
      .values({
        id,
        workspaceId,
        url,
        events: [...new Set(events)],
        keyVersion,
        createdAt: deps.clock.now(),
      })
      .onConflictDoNothing()
      .returning({ id: endpoints.id });
    if (!created)
      throw new DomainError(
        "conflict",
        "This receiver already has a subscription."
      );
  } else {
    const [changed] =
      change.kind === "rotate"
        ? await deps.db
            .update(endpoints)
            .set({ keyVersion })
            .where(where)
            .returning({ id: endpoints.id })
        : await deps.db
            .delete(endpoints)
            .where(where)
            .returning({ id: endpoints.id });
    if (!changed) throw new DomainError("not_found", "Endpoint not found.");
  }
  await recordAuditEvent(deps, deps.requestContext, {
    action: "webhook.configured",
    actor: { kind: "user", userId: actor.userId },
    workspaceId,
    target: { type: "webhook", id },
    metadata: { operation: change.kind },
  });
  return {
    id,
    secret:
      change.kind === "remove"
        ? null
        : (
            await webhookSigner(deps.config.BETTER_AUTH_SECRET, {
              id,
              keyVersion,
            })
          ).secret,
  };
}
