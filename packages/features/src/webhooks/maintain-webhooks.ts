import { and, eq, lt } from "drizzle-orm";
import type { JobDeps } from "../jobs";
import type { RequestContext } from "../kernel";
import { dispatchWebhooks } from "./dispatch-webhooks";
import { webhookDeliveries as deliveries } from "./webhooks.schema";

/** An hourly sweep catches a crash between D1 commit and queue.send. The
 * consumer deduplicates messages, including a delayed original delivery. */
export async function maintainWebhooks(
  deps: Pick<JobDeps, "clock" | "db" | "jobQueue" | "errors" | "ids">,
  requestContext: RequestContext
) {
  const now = deps.clock.now().getTime();
  await deps.db
    .delete(deliveries)
    .where(lt(deliveries.createdAt, new Date(now - 7 * 86_400_000)));
  const unsent = await deps.db
    .select({ id: deliveries.id, workspaceId: deliveries.workspaceId })
    .from(deliveries)
    .where(
      and(
        eq(deliveries.status, "queued"),
        lt(deliveries.createdAt, new Date(now - 900_000))
      )
    )
    .orderBy(deliveries.createdAt)
    .limit(50);
  await dispatchWebhooks({ ...deps, requestContext }, unsent);
}
