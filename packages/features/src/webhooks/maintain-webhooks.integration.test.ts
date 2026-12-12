import { expect, it } from "vitest";
import {
  fixedClock,
  seedUser,
  seedWorkspace,
  testApp,
  useCaseDeps,
} from "../../test/fixtures";
import { configureWebhook } from "./configure-webhook";
import { SIMULATOR } from "./domain";
import { listWebhooks } from "./list-webhooks";
import { maintainWebhooks } from "./maintain-webhooks";
import { sendWebhook } from "./send-webhook";

it("webhooks.maintain retries stalled jobs by the original id and deletes expired history", async () => {
  const owner = await seedWorkspace((await seedUser("Hook Recovery")).id);
  const deps = {
    ...useCaseDeps(),
    config: { OUTGOING_WEBHOOK_URLS: [], BETTER_AUTH_SECRET: testApp.secret },
  };
  const { id: endpointId } = await configureWebhook(deps, owner, {
    kind: "create",
    input: { url: SIMULATOR, events: ["note.created"] },
  });
  await sendWebhook(deps, owner, { endpointId });
  await maintainWebhooks(
    { ...deps, clock: fixedClock("2026-10-28T13:00:00.000Z") },
    deps.requestContext
  );
  expect(deps.jobQueue.sent).toHaveLength(2);
  expect(deps.jobQueue.sent[0]?.envelope.data).toEqual(
    deps.jobQueue.sent[1]?.envelope.data
  );
  await maintainWebhooks(
    { ...deps, clock: fixedClock("2026-11-06T12:00:00.000Z") },
    deps.requestContext
  );
  expect((await listWebhooks(deps, owner)).deliveries).toEqual([]);
});
