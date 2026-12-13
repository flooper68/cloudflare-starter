import { and, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";

import { chunked, defineTrashableEntity } from "../trash";
import { FILE_TRASH_RETENTION_DAYS } from "./domain";
import { files, pendingFileCleanup } from "./files.schema";

/** R2 deletes at most 1000 keys per call; D1 binds at most 100 parameters. */
const IDS_PER_STATEMENT = 50;

/**
 * Files in the trash (docs/guides/how-to-use-trash.md). Restoring needs `files.write`; no
 * storage check, since a trashed file still counts toward `storage_bytes`. `purge` is
 * also the GDPR path: account erasure deletes a workspace's files through it (or
 * deleteWorkspaceFiles), bypassing the trash.
 */
export const fileTrash = defineTrashableEntity<typeof files.$inferSelect>({
  type: "file",
  table: files,
  retentionDays: FILE_TRASH_RETENTION_DAYS,
  permission: "files.write",
  summarize: (file) => ({ label: file.filename, sizeBytes: file.sizeBytes }),
  checkRestore: async () => {},
  async purge(deps, ids, options) {
    const purgedIds: string[] = [];
    for (const chunk of chunked(ids, IDS_PER_STATEMENT)) {
      // Capture the exact rows, audit and cleanup intent inside the same transaction.
      const eligible = options.trashedOnly
        ? and(
            isNotNull(files.deletedAt),
            options.trashedAtOrBefore
              ? lte(files.deletedAt, options.trashedAtOrBefore)
              : undefined
          )
        : undefined;
      const where = and(inArray(files.id, chunk), eligible);
      const audit = options.audit;
      const statements = audit
        ? [...new Set(chunk)].map((id) =>
            audit(
              id,
              sql`exists(select 1 from ${files} where ${and(eq(files.id, id), eligible)})`
            )
          )
        : [];
      const [deleted] = await deps.db.batch([
        deps.db
          .select({ id: files.id, r2Key: files.r2Key })
          .from(files)
          .where(where),
        ...statements,
        deps.db
          .insert(pendingFileCleanup)
          .select(sql`
          SELECT ${files.r2Key}, 'upload', ${files.workspaceId}, NULL, 0,
            CAST(unixepoch('subsec')*1000 AS INTEGER), NULL, 0
          FROM ${files} WHERE ${where}
        `)
          .onConflictDoNothing(),
        deps.db.delete(files).where(where),
      ]);
      if (deleted.length > 0) {
        await options.onRowsDeleted?.(deleted.map((row) => row.id));
        const keys = deleted.map((row) => row.r2Key);
        await deps.bucket.delete(keys);
        await deps.db
          .delete(pendingFileCleanup)
          .where(
            and(
              eq(pendingFileCleanup.kind, "upload"),
              inArray(pendingFileCleanup.target, keys)
            )
          );
      }
      purgedIds.push(...deleted.map((row) => row.id));
    }
    return { purgedIds };
  },
});
