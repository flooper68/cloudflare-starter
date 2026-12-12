import { expect, it, vi } from "vitest";
import {
  createMemoryErrorReporter,
  createMemoryJobQueue,
  createRequestContext,
} from "../platform";

import { dispatchWebhooks } from "./dispatch-webhooks";

it("does not fail the original write if Queues is temporarily unavailable", async () => {
  const errors = createMemoryErrorReporter();
  const jobQueue = createMemoryJobQueue();
  const ids = { uuid: () => "00000000-0000-4000-8000-000000000001" };
  const requestContext = createRequestContext(
    { ids },
    { source: "http", release: "test", environment: "local" }
  );
  vi.spyOn(jobQueue, "send").mockRejectedValue(new Error("not available"));
  const capture = vi.spyOn(errors, "capture");
  await dispatchWebhooks(
    {
      clock: { now: () => new Date(0) },
      ids,
      jobQueue,
      requestContext,
      errors,
    },
    [{ id: "delivery", workspaceId: "ws" }]
  );
  expect(capture).toHaveBeenCalledOnce();
});
