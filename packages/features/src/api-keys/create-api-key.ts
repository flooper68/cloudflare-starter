import { and, eq, lte, sql } from "drizzle-orm";
import type { z } from "zod";
import { recordAuditEvent } from "../audit";
import type { Database } from "../database";
import {
  type Clock,
  DomainError,
  type Ids,
  type RequestContext,
} from "../kernel";
import { sha256Hex } from "../platform";
import { type Actor, requirePermission } from "../workspaces";
import { workspaceApiKeys } from "./api-keys.schema";
import { createApiKeySchema } from "./domain/api-key";

export interface ApiKeyDeps {
  readonly db: Database;
  readonly clock: Clock;
  readonly ids: Ids;
  readonly requestContext: RequestContext;
}

/** Only a recent interactive sign-in can mint an independent workspace credential. */
export async function createApiKey(
  deps: ApiKeyDeps,
  actor: Actor,
  input: z.infer<typeof createApiKeySchema>,
  factorVerified: boolean
) {
  requirePermission(actor, "apiKeys.manage");
  const { name, scope, days } = createApiKeySchema.parse(input);
  const id = deps.ids.uuid();
  const token = `wk_${(deps.ids.uuid() + deps.ids.uuid()).replaceAll("-", "")}`;
  const tokenHash = await sha256Hex(token);
  const now = deps.clock.now();
  const expiresAt = new Date(now.getTime() + days * 86400000);
  const { workspaceId, userId } = actor;
  // D1 executes a batch in one transaction. Enforce the cap in the insert itself.
  const [, inserted] = await deps.db.batch([
    deps.db
      .delete(workspaceApiKeys)
      .where(
        and(
          eq(workspaceApiKeys.workspaceId, workspaceId),
          lte(workspaceApiKeys.expiresAt, now)
        )
      ),
    deps.db
      .insert(workspaceApiKeys)
      .select(sql`
      select ${id},${workspaceId},${userId},${name},${scope},${tokenHash},${Number(factorVerified)},${now.getTime()},${expiresAt.getTime()}
      where (select count(*) from workspace_api_keys where workspace_id = ${workspaceId}) < 20
    `)
      .returning({ id: workspaceApiKeys.id }),
  ]);
  if (!inserted.length)
    throw new DomainError(
      "conflict",
      "Revoke a key before creating another. A workspace can have up to 20 active keys."
    );
  await recordAuditEvent(deps, deps.requestContext, {
    action: "api_key.created",
    actor: { kind: "user", userId },
    workspaceId,
    target: { type: "api_key", id },
    metadata: { scope, days },
  });
  return { id, token, expiresAt: expiresAt.toISOString() };
}
