import { and, eq, gt } from "drizzle-orm";
import {
  findUserById,
  type SecuritySettings,
  securityDecision,
  user,
} from "../accounts";
import { recordAuditEvent } from "../audit";
import { sha256Hex } from "../platform";
import { can, isRole, workspaceMembers as members } from "../workspaces";
import { workspaceApiKeys as keys } from "./api-keys.schema";
import type { ApiKeyDeps } from "./create-api-key";
import type { ApiKeyScope } from "./domain/api-key";

export interface ApiKeyGrant {
  readonly id: string;
  readonly workspaceId: string;
  readonly scope: ApiKeyScope;
  readonly expiresAt: Date;
}

/** Resolve from D1 on each request. The grant cannot select another user or workspace. */
export async function authenticateApiKey(
  deps: ApiKeyDeps,
  token: string,
  settings: SecuritySettings
) {
  if (!/^wk_[0-9a-f]{64}$/.test(token)) return null;
  const [row] = await deps.db
    .select({
      id: keys.id,
      scope: keys.scope,
      workspaceId: keys.workspaceId,
      expiresAt: keys.expiresAt,
      userId: keys.userId,
      role: members.role,
      platformRole: user.role,
      enrolled: user.twoFactorEnabled,
      factorVerified: keys.factorVerified,
    })
    .from(keys)
    .innerJoin(
      members,
      and(
        eq(members.workspaceId, keys.workspaceId),
        eq(members.userId, keys.userId)
      )
    )
    .innerJoin(user, eq(user.id, keys.userId))
    .where(
      and(
        eq(keys.tokenHash, await sha256Hex(token)),
        gt(keys.expiresAt, deps.clock.now())
      )
    )
    .limit(1);
  if (!row || !isRole(row.role) || !can(row.role, "apiKeys.manage"))
    return null;
  // Reject new requirements and enrollment changes until the owner issues a fresh key.
  if (
    (row.enrolled === true) !== row.factorVerified ||
    securityDecision(settings, {
      role: row.platformRole,
      enrolled: row.enrolled === true,
      verified: row.factorVerified,
    }) !== "allowed"
  )
    return null;
  const principal = await findUserById(deps, row.userId);
  if (!principal) return null;
  const { id, workspaceId, scope, expiresAt } = row;
  await recordAuditEvent(deps, deps.requestContext, {
    action: "api_key.authenticated",
    actor: { kind: "user", userId: row.userId },
    workspaceId,
    target: { type: "api_key", id },
  });
  return { user: principal, grant: { id, workspaceId, scope, expiresAt } };
}
