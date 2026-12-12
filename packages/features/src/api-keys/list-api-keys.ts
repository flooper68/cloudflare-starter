import { and, desc, eq, gt } from "drizzle-orm";
import type { Database } from "../database";
import type { Clock } from "../kernel";
import { type Actor, requirePermission } from "../workspaces";
import { workspaceApiKeys as keys } from "./api-keys.schema";

/** Return only public metadata. The token and its digest are never listed. */
export async function listApiKeys(
  deps: { db: Database; clock: Clock },
  actor: Actor
) {
  requirePermission(actor, "apiKeys.manage");
  const rows = await deps.db
    .select({
      id: keys.id,
      name: keys.name,
      scope: keys.scope,
      userId: keys.userId,
      createdAt: keys.createdAt,
      expiresAt: keys.expiresAt,
    })
    .from(keys)
    .where(
      and(
        eq(keys.workspaceId, actor.workspaceId),
        gt(keys.expiresAt, deps.clock.now())
      )
    )
    .orderBy(desc(keys.createdAt));
  return {
    items: rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    })),
  };
}
