import { and, eq, gt, sql } from "drizzle-orm";
import type { Database } from "../database";
import { enqueueJob, JOB_MAX_RETRIES } from "../jobs";
import type { Clock, Ids, RequestContext } from "../kernel";
import type { ErrorReporter, JobQueue } from "../platform";
import { dataExportJob, EXPORT_LEASE_MS, purgeDataExportsJob } from "./domain";
import { dataRequests } from "./privacy.schema";
/** Expired downloads and abandoned attempts; small rounds, continued through the queue. */
export async function purgeDataExports(
  deps: {
    readonly db: Database;
    readonly bucket: R2Bucket;
    readonly clock: Clock;
    readonly ids: Ids;
    readonly jobQueue: JobQueue;
    readonly errors: ErrorReporter;
    readonly requestContext: RequestContext;
  },
  input: { readonly asOf: string; readonly after?: string }
) {
  const t = dataRequests;
  const now = Date.parse(input.asOf);
  // An admission can outlive a failed producer, or a worker can stop during
  // a lease. Re-delivery is safe because buildDataExport claims the row.
  const due = sql`(
    (${t.status} IN ('expired','failed') AND ${t.objectKey} IS NOT NULL)
    OR (${t.status}='ready' AND ${t.expiresAt}<=${now})
    OR (${t.status}='queued' AND ${t.createdAt}<=${now - EXPORT_LEASE_MS})
    OR (${t.status}='building' AND ${t.leaseUntil}<${now})
  )`;
  const rows = await deps.db
    .select()
    .from(t)
    .where(and(due, input.after ? gt(t.id, input.after) : undefined))
    .orderBy(t.id)
    .limit(50);
  let purged = 0;
  for (const candidate of rows) {
    try {
      const abandoned =
        candidate.status === "queued" || candidate.status === "building";
      if (
        abandoned &&
        candidate.buildAttempts <= JOB_MAX_RETRIES &&
        candidate.createdAt.getTime() > now - 86400000
      ) {
        await enqueueJob(
          deps,
          dataExportJob,
          { requestId: candidate.id },
          {
            context: {
              ...deps.requestContext,
              userId: candidate.userId,
              workspaceId:
                candidate.scope === "workspace" ? candidate.subjectId : null,
            },
          }
        );
        continue;
      }
      // Recheck the lease and status before touching any object. Use only the
      // references returned by the invalidation, never a stale snapshot.
      const [row] = await deps.db
        .update(t)
        .set({
          status:
            abandoned || candidate.status === "failed" ? "failed" : "expired",
          attemptId: null,
          leaseUntil: null,
          ...(abandoned
            ? { failure: "Export could not be completed. Try again later." }
            : {}),
        })
        .where(and(eq(t.id, candidate.id), eq(t.status, candidate.status), due))
        .returning();
      if (!row) continue;
      purged++;
      if (row.uploadId && row.objectKey)
        await deps.bucket
          .resumeMultipartUpload(row.objectKey, row.uploadId)
          .abort();
      if (row.objectKey) await deps.bucket.delete(row.objectKey);
      await deps.db
        .update(t)
        .set({ objectKey: null, uploadId: null, leaseUntil: null })
        .where(eq(t.id, row.id));
    } catch (error) {
      // The next hourly sweep retries this row. Keep moving past a broken object.
      deps.errors.capture(error, deps.requestContext, {
        "app.privacy.operation": "maintain_export",
      });
    }
  }
  if (rows.length === 50)
    await enqueueJob(
      deps,
      purgeDataExportsJob,
      { ...input, after: rows.at(-1)?.id },
      {
        context: deps.requestContext,
      }
    );
  return { purged };
}
