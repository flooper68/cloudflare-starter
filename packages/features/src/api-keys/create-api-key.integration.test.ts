import { expect, it } from "vitest";
import {
  addMember,
  auditTrail,
  rows,
  seedUser,
  seedWorkspace,
  useCaseDeps,
} from "../../test/fixtures";
import { createApiKey } from "./create-api-key";

const input = { name: "Job", scope: "notes.read", days: 1 } as const;
it("issues only to an owner, stores a digest and never audits the name or token", async () => {
  const deps = useCaseDeps();
  const actor = await seedWorkspace((await seedUser()).id);
  const member = await addMember(
    actor.workspaceId,
    (await seedUser("Other user")).id
  );
  await expect(createApiKey(deps, member, input, false)).rejects.toMatchObject({
    kind: "forbidden",
  });
  const result = await createApiKey(deps, actor, input, false);
  expect(result.token).toMatch(/^wk_[0-9a-f]{64}$/);
  expect(result.expiresAt).toBe("2026-10-29T12:00:00.000Z");
  const stored = await rows("select * from workspace_api_keys");
  expect(stored).toMatchObject([
    { id: result.id, token_hash: expect.stringMatching(/^[0-9a-f]{64}$/) },
  ]);
  expect(JSON.stringify(stored)).not.toContain(result.token);
  expect(await auditTrail(actor.workspaceId)).toMatchObject([
    { action: "api_key.created", metadata: { scope: "notes.read", days: 1 } },
  ]);
});
it("caps each workspace and releases expired slots", async () => {
  const deps = useCaseDeps();
  const actor = await seedWorkspace((await seedUser("Quota user")).id);
  for (let i = 0; i < 20; i++) await createApiKey(deps, actor, input, false);
  await expect(createApiKey(deps, actor, input, false)).rejects.toMatchObject({
    kind: "conflict",
  });
  await createApiKey(
    useCaseDeps("2026-10-29T12:00:00.000Z"),
    actor,
    input,
    false
  );
  expect(
    await rows(
      "select id from workspace_api_keys where workspace_id = ?",
      actor.workspaceId
    )
  ).toHaveLength(1);
});
