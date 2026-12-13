import { type SQL, sql } from "drizzle-orm";
import { z } from "zod";

import type { Database } from "../database";
import type { Clock, Ids, RequestContext } from "../kernel";
import { auditEvents } from "./audit.schema";
import {
  type AuditEventInput,
  auditEventSchema,
  findSecretKeys,
  InvalidAuditInputError,
  toAuditEvent,
} from "./domain";

type AuditDeps = {
  readonly db: Database;
  readonly clock: Clock;
  readonly ids: Ids;
};

function prepare(
  deps: AuditDeps,
  context: RequestContext,
  input: AuditEventInput,
  when?: SQL
) {
  const parsed = auditEventSchema.safeParse(input);
  if (!parsed.success) {
    throw new InvalidAuditInputError(
      `Invalid audit event: ${z.prettifyError(parsed.error)}`
    );
  }
  const event = parsed.data;
  const secretKeys = findSecretKeys(event.metadata);
  if (secretKeys.length > 0) {
    throw new InvalidAuditInputError(
      `Audit metadata must not carry credentials: ${secretKeys.join(", ")}`
    );
  }

  const actor = event.actor ?? {
    kind: context.userId ? ("user" as const) : ("system" as const),
    userId: context.userId,
  };
  const row = {
    id: deps.ids.uuid(),
    occurredAt: deps.clock.now(),
    action: event.action,
    outcome: event.outcome,
    actorUserId: actor.userId ?? null,
    actorKind: actor.kind,
    // The context's impersonator applies to events its own (impersonated) user acts in.
    impersonatorUserId:
      actor.impersonatorUserId ??
      (actor.userId && actor.userId === context.userId
        ? (context.impersonatorUserId ?? null)
        : null),
    targetType: event.target.type,
    targetId: event.target.id,
    workspaceId: event.workspaceId ?? context.workspaceId,
    traceId: context.traceId,
    source: context.source,
    ip: context.ip,
    metadata: event.metadata,
  };
  // The conditional form uses the schema's column order, just like Drizzle INSERT SELECT.
  const statement = when
    ? deps.db.insert(auditEvents).select(sql`SELECT
       ${row.id}, ${row.occurredAt.getTime()}, ${row.action}, ${row.outcome},
       ${row.actorUserId}, ${row.actorKind}, ${row.impersonatorUserId}, ${row.targetType},
       ${row.targetId}, ${row.workspaceId}, ${row.traceId}, ${row.source}, ${row.ip},
       ${JSON.stringify(row.metadata)} WHERE ${when}`)
    : deps.db.insert(auditEvents).values(row);
  return { statement, row };
}

async function append(
  deps: AuditDeps,
  context: RequestContext,
  input: AuditEventInput
) {
  const { statement, row } = prepare(deps, context, input);
  await statement;
  return toAuditEvent(row);
}

/**
 * Appends one event to the audit log. The origin comes from the request context: its
 * trace id, source (http, queue, cron), IP, and by default its user as the actor and its
 * workspace. Throws InvalidAuditInputError for an action, target or metadata the catalog
 * does not allow, or metadata with a credential-like key.
 */
export const recordAuditEvent = Object.assign(append, {
  /** Prepare the validated insert for the same transaction as the business change. */
  statement(
    deps: AuditDeps,
    context: RequestContext,
    input: AuditEventInput,
    when?: SQL
  ) {
    return prepare(deps, context, input, when).statement;
  },
});
