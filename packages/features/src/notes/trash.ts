import { and, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";

import { chunked, defineTrashableEntity } from "../trash";
import { NOTE_TRASH_RETENTION_DAYS } from "./domain";
import { notes } from "./notes.schema";

/** D1 binds at most 100 parameters per statement. */
const IDS_PER_STATEMENT = 50;

/**
 * Notes in the trash (docs/guides/how-to-use-trash.md). Restoring needs `notes.write`
 * and room in the plan's `notes` limit (trashed notes do not count toward it). A note owns
 * nothing outside D1; its comments go with it (ON DELETE CASCADE). `purge` is also the
 * erasure path, bypassing the trash.
 */
export const noteTrash = defineTrashableEntity<typeof notes.$inferSelect>({
  type: "note",
  table: notes,
  retentionDays: NOTE_TRASH_RETENTION_DAYS,
  permission: "notes.write",
  summarize: (note) => ({ label: note.title, sizeBytes: null }),
  async checkRestore(deps, actor, rows) {
    await deps.billing.requireLimit(actor.workspaceId, "notes", rows.length);
  },
  async purge(deps, ids, options) {
    const purgedIds: string[] = [];
    for (const chunk of chunked(ids, IDS_PER_STATEMENT)) {
      // Capture the exact rows, audit and cleanup intent inside the same transaction.
      const eligible = options.trashedOnly
        ? and(
            isNotNull(notes.deletedAt),
            options.trashedAtOrBefore
              ? lte(notes.deletedAt, options.trashedAtOrBefore)
              : undefined
          )
        : undefined;
      const where = and(inArray(notes.id, chunk), eligible);
      const audit = options.audit;
      const statements = audit
        ? [...new Set(chunk)].map((id) =>
            audit(
              id,
              sql`exists(select 1 from ${notes} where ${and(eq(notes.id, id), eligible)})`
            )
          )
        : [];
      const [deleted] = await deps.db.batch([
        deps.db.select({ id: notes.id }).from(notes).where(where),
        ...statements,

        deps.db.delete(notes).where(where),
      ]);
      if (deleted.length > 0)
        await options.onRowsDeleted?.(deleted.map((row) => row.id));
      purgedIds.push(...deleted.map((row) => row.id));
    }
    return { purgedIds };
  },
});
