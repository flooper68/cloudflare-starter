import { enqueueJob } from "../jobs";
import type { Clock, Ids, RequestContext } from "../kernel";
import type { ErrorReporter, JobQueue } from "../platform";
import { deliverWebhookJob } from "./domain";

/** Queuing failures leave the durable rows for the hourly recovery job. */
export async function dispatchWebhooks(
  deps: {
    clock: Clock;
    ids: Ids;
    requestContext: RequestContext;
    jobQueue?: JobQueue;
    errors?: ErrorReporter;
  },
  deliveries: readonly { workspaceId: string; id: string }[]
) {
  const jobQueue = deps.jobQueue;
  const failed: string[] = [];
  if (!jobQueue) return failed;
  for (const { workspaceId, id } of deliveries) {
    const context = { ...deps.requestContext, workspaceId };
    try {
      await enqueueJob(
        { ...deps, jobQueue },
        deliverWebhookJob,
        { workspaceId, deliveryId: id },
        { context }
      );
    } catch (error) {
      failed.push(id);
      deps.errors?.capture(error, context, {
        "app.job.type": deliverWebhookJob.type,
      });
    }
  }
  return failed;
}
