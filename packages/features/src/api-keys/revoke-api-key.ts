import { and, eq } from "drizzle-orm";
import { recordAuditEvent } from "../audit";
import { DomainError } from "../kernel";
import { type Actor, requirePermission } from "../workspaces";
import { workspaceApiKeys as keys } from "./api-keys.schema";
import type { ApiKeyDeps } from "./create-api-key";

export async function revokeApiKey(
  deps: ApiKeyDeps,
  actor: Actor,
  input: { id: string }
) {
  requirePermission(actor, "apiKeys.manage");
  const [removed] = await deps.db
    .delete(keys)
    .where(and(eq(keys.workspaceId, actor.workspaceId), eq(keys.id, input.id)))
    .returning({ id: keys.id });
  if (!removed) throw new DomainError("not_found", "API key not found.");
  await recordAuditEvent(deps, deps.requestContext, {
    action: "api_key.revoked",
    actor: { kind: "user", userId: actor.userId },
    workspaceId: actor.workspaceId,
    target: { type: "api_key", id: removed.id },
  });
  return removed;
}
