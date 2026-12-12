import { expect, it, vi } from "vitest";
import {
  seedUser,
  seedWorkspace,
  testApp,
  useCaseDeps,
} from "../../test/fixtures";
import { configureWebhook } from "./configure-webhook";
import { deliverWebhook } from "./deliver-webhook";
import { listWebhooks } from "./list-webhooks";
import { sendWebhook } from "./send-webhook";

it("rechecks destinations, signs POSTs, retries with the same event, stops after success or removal", async () => {
  const owner = await seedWorkspace((await seedUser("Hook Retry")).id);
  const url = "https://hooks.example.com/notes";
  const deps = {
    ...useCaseDeps(),
    app: { ...testApp, webhookUrls: [url] },
    config: {
      BETTER_AUTH_SECRET: testApp.secret,
      OUTGOING_WEBHOOK_URLS: [url],
    },
  };
  const { id: endpointId } = await configureWebhook(deps, owner, {
    kind: "create",
    input: { url, events: ["note.created"] },
  });
  const { id: deliveryId } = await sendWebhook(deps, owner, { endpointId });
  const input = { deliveryId, workspaceId: owner.workspaceId };
  const send = vi
    .fn(
      async (_url: string, _options: RequestInit) =>
        new Response(null, { status: 204 })
    )
    .mockResolvedValueOnce(new Response(null, { status: 302 }));
  await expect(deliverWebhook(deps, input, 1, send)).rejects.toThrow(
    "delivery failed"
  );
  expect((await listWebhooks(deps, owner)).deliveries[0]).toMatchObject({
    status: "retrying",
    attempts: 1,
    httpStatus: 302,
  });
  await deliverWebhook(deps, input, 2, send);
  await deliverWebhook(deps, input, 3, send);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send).toHaveBeenCalledWith(
    url,
    expect.objectContaining({
      method: "POST",
      redirect: "manual",
      headers: expect.objectContaining({
        "webhook-signature": expect.stringMatching(/^v1,/),
      }),
    })
  );
  expect(send.mock.calls[0]?.[1].body).toBe(send.mock.calls[1]?.[1].body);
  expect((await listWebhooks(deps, owner)).deliveries[0]).toMatchObject({
    status: "delivered",
    attempts: 2,
    httpStatus: 204,
  });
  const failed = await sendWebhook(deps, owner, { endpointId });
  send.mockRejectedValueOnce(new Error("private details"));
  await expect(
    deliverWebhook(deps, { ...input, deliveryId: failed.id }, 6, send)
  ).rejects.toThrow("Webhook delivery failed");
  expect(
    (await listWebhooks(deps, owner)).deliveries.find(
      (row) => row.id === failed.id
    )?.status
  ).toBe("failed");
  const blocked = await sendWebhook(deps, owner, { endpointId });
  await deliverWebhook(
    { ...deps, app: testApp },
    { ...input, deliveryId: blocked.id },
    1,
    send
  );
  await configureWebhook(deps, owner, { kind: "remove", endpointId });
  await deliverWebhook(deps, input, 4, send);
  expect(send).toHaveBeenCalledTimes(3);
  expect((await listWebhooks(deps, owner)).deliveries).toHaveLength(0);
});
