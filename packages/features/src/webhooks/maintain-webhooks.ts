import { and, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import { enqueueJob, JOB_MAX_RETRIES, type JobDeps } from "../jobs";
import type { RequestContext } from "../kernel";
import { dispatchWebhooks } from "./dispatch-webhooks";
import { maintainWebhooksJob } from "./domain";
import { webhookDeliveries as deliveries } from "./webhooks.schema";

/** Only completed history expires. A stable cursor drains the backlog even
 * when the oldest delivery cannot be published yet. */
export async function maintainWebhooks(
  deps: Pick<JobDeps, "clock" | "db" | "jobQueue" | "errors" | "ids">,
  requestContext: RequestContext,
  { after }: { after?: { createdAt: number; id: string } } = {}
) {
  const now = deps.clock.now().getTime();
  if (!after)
    await deps.db.delete(deliveries).where(
      and(
        inArray(deliveries.status, ["delivered", "simulated", "failed"]),
        // Legacy, already completed rows have only their original timestamp.
        lt(deliveries.createdAt, new Date(now - 7 * 86_400_000)),
        sql`coalesce(${deliveries.completedAt}, ${deliveries.createdAt}) < ${now - 7 * 86_400_000}`
      )
    );
  const t = deliveries;
  const unsent = await deps.db
    .select({ id: t.id, workspaceId: t.workspaceId, createdAt: t.createdAt })
    .from(t)
    .where(
      and(
        inArray(t.status, ["queued", "retrying"]),
        lt(t.createdAt, new Date(now - 900_000)),
        after
          ? or(
              gt(t.createdAt, new Date(after.createdAt)),
              and(
                eq(t.createdAt, new Date(after.createdAt)),
                gt(t.id, after.id)
              )
            )
          : undefined
      )
    )
    .orderBy(t.createdAt, t.id)
    .limit(50);
  const failed = await dispatchWebhooks({ ...deps, requestContext }, unsent);
  // Persist failed recovery sends so a prolonged queue outage is visible
  // as a terminal delivery that the owner can explicitly redeliver.
  if (failed.length)
    await deps.db
      .update(t)
      .set({
        attempts: sql`${t.attempts}+1`,
        completedAt: sql`case when ${t.attempts}>=${JOB_MAX_RETRIES} then ${now} else null end`,
        status: sql`case when ${t.attempts}>=${JOB_MAX_RETRIES} then 'failed' else ${t.status} end`,
      })
      .where(
        and(inArray(t.id, failed), inArray(t.status, ["queued", "retrying"]))
      );
  const last = unsent.at(-1);
  if (last && unsent.length === 50)
    await enqueueJob(
      deps,
      maintainWebhooksJob,
      { after: { createdAt: last.createdAt.getTime(), id: last.id } },
      { context: requestContext }
    );
}
