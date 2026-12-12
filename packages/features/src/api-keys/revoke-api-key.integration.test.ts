import { expect, it } from "vitest";
import {
  auditTrail,
  seedUser,
  seedWorkspace,
  useCaseDeps,
} from "../../test/fixtures";
import { createApiKey } from "./create-api-key";
import { revokeApiKey } from "./revoke-api-key";

it("only revokes in the owning workspace and records the public id", async () => {
  const deps = useCaseDeps();
  const actor = await seedWorkspace((await seedUser()).id);
  const other = await seedWorkspace((await seedUser("Other user")).id);
  const { id } = await createApiKey(
    deps,
    actor,
    { name: "Job", scope: "notes.read", days: 1 },
    false
  );
  await expect(revokeApiKey(deps, other, { id })).rejects.toMatchObject({
    kind: "not_found",
  });
  await expect(revokeApiKey(deps, actor, { id })).resolves.toEqual({ id });
  await expect(revokeApiKey(deps, actor, { id })).rejects.toMatchObject({
    kind: "not_found",
  });
  expect(await auditTrail(actor.workspaceId)).toContainEqual(
    expect.objectContaining({
      action: "api_key.revoked",
      target: `api_key:${id}`,
    })
  );
});
