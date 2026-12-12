import { expect, it } from "vitest";
import {
  addMember,
  auditTrail,
  seedUser,
  seedWorkspace,
  useCaseDeps,
} from "../../test/fixtures";
import { configureWebhook } from "./configure-webhook";
import { SIMULATOR } from "./domain";
import { listWebhooks } from "./list-webhooks";

it("creates and rotates unique workspace keys only as an owner and omits the material from history", async () => {
  const owner = await seedWorkspace((await seedUser("Hook Admin")).id);
  const member = await addMember(
    owner.workspaceId,
    (await seedUser("Hook Member")).id
  );
  const deps = {
    ...useCaseDeps(),
    config: { OUTGOING_WEBHOOK_URLS: [], BETTER_AUTH_SECRET: "app" },
  };
  const create = {
    kind: "create" as const,
    input: { url: SIMULATOR, events: ["note.created" as const] },
  };
  await expect(configureWebhook(deps, member, create)).rejects.toMatchObject({
    kind: "forbidden",
  });
  const { id, secret } = await configureWebhook(deps, owner, create);
  expect(secret).toMatch(/^whsec_/);
  await expect(configureWebhook(deps, owner, create)).rejects.toMatchObject({
    kind: "conflict",
  });
  const rotated = await configureWebhook(deps, owner, {
    kind: "rotate",
    endpointId: id,
  });
  expect(rotated.secret).not.toBe(secret);
  expect(JSON.stringify(await listWebhooks(deps, owner))).not.toContain(
    "whsec_"
  );
  expect(JSON.stringify(await auditTrail(owner.workspaceId))).not.toContain(
    "whsec_"
  );
  await configureWebhook(deps, owner, { kind: "remove", endpointId: id });
  expect((await listWebhooks(deps, owner)).subscriptions).toHaveLength(0);
});
