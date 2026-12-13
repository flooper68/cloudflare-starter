import { recordAuditEvent } from "../audit";
import type { Database } from "../database";
import type { BillingGate, Clock, Ids, RequestContext } from "../kernel";
import type { ErrorReporter, JobQueue, ProductAnalytics } from "../platform";
import { trackEvent } from "../product-analytics";
import { dispatchWebhooks, prepareWebhooks } from "../webhooks";
import { type Actor, requirePermission } from "../workspaces";
import {
  type CreateNoteInput,
  createNoteInputSchema,
  noteCreatedEvent,
  noteLengthBucket,
} from "./domain";
import { notes } from "./notes.schema";

/**
 * Writes a new note in the actor's workspace. Checks, in order: the permission
 * (`notes.write`), then the plan's `notes` limit (live notes; a refusal is
 * `limit_reached`). Records `note.created` and the `notes.created` product event.
 */
export async function createNote(
  deps: {
    readonly db: Database;
    readonly jobQueue?: JobQueue;
    readonly errors?: ErrorReporter;
    readonly clock: Clock;
    readonly ids: Ids;
    readonly requestContext: RequestContext;
    readonly billing: BillingGate;
    readonly analytics: ProductAnalytics;
  },
  actor: Actor,
  input: CreateNoteInput
): Promise<{ readonly id: string; readonly createdAt: string }> {
  requirePermission(actor, "notes.write");
  const parsed = createNoteInputSchema.parse(input);
  await deps.billing.requireLimit(actor.workspaceId, "notes", 1);

  const id = deps.ids.uuid();
  const now = deps.clock.now();
  const [, , deliveries] = await deps.db.batch([
    deps.db.insert(notes).values({
      id,
      workspaceId: actor.workspaceId,
      title: parsed.title,
      body: parsed.body,
      createdBy: actor.userId,
      createdAt: now,
      updatedBy: actor.userId,
      updatedAt: now,
    }),
    recordAuditEvent.statement(deps, deps.requestContext, {
      action: "note.created",
      actor: { kind: "user", userId: actor.userId },
      workspaceId: actor.workspaceId,
      target: { type: "note", id },
    }),
    prepareWebhooks(deps, actor, "note.created", id, now),
  ]);

  trackEvent(
    deps,
    {
      ...deps.requestContext,
      userId: actor.userId,
      workspaceId: actor.workspaceId,
    },
    noteCreatedEvent,
    { length: noteLengthBucket(parsed.body) }
  );
  await dispatchWebhooks(deps, deliveries);
  return { id, createdAt: now.toISOString() };
}
