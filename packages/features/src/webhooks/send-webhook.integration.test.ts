import { expect, it, vi } from "vitest";
import {
  seedUser,
  seedWorkspace,
  testApp,
  useCaseDeps,
} from "../../test/fixtures";
import { configureWebhook } from "./configure-webhook";
import { deliverWebhook } from "./deliver-webhook";
import { SIMULATOR } from "./domain";
import { listWebhooks } from "./list-webhooks";
import { sendWebhook } from "./send-webhook";

it("simulates a test and redelivers as a new job with the original event id", async () => {
  const owner = await seedWorkspace((await seedUser("Hook Sim")).id);
  const deps = {
    ...useCaseDeps(),
    app: testApp,
    config: { OUTGOING_WEBHOOK_URLS: [], BETTER_AUTH_SECRET: testApp.secret },
  };
  const { id: endpointId } = await configureWebhook(deps, owner, {
    kind: "create",
    input: { url: SIMULATOR, events: ["note.created"] },
  });
  const { id: deliveryId } = await sendWebhook(deps, owner, { endpointId });
  const send = vi.fn();
  await expect(sendWebhook(deps, owner, { deliveryId })).rejects.toMatchObject({
    kind: "conflict",
  });
  await deliverWebhook(
    deps,
    { deliveryId, workspaceId: owner.workspaceId },
    1,
    send
  );
  expect(send).not.toHaveBeenCalled();
  const replay = await sendWebhook(deps, owner, { deliveryId });
  expect(replay.id).not.toBe(deliveryId);
  const { deliveries } = await listWebhooks(deps, owner);
  expect(deliveries).toHaveLength(2);
  expect(deliveries[0]?.eventId).toBe(deliveries[1]?.eventId);
});
