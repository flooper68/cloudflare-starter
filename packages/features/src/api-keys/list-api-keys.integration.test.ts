import { expect, it } from "vitest";
import { seedUser, seedWorkspace, useCaseDeps } from "../../test/fixtures";
import { createApiKey } from "./create-api-key";
import { listApiKeys } from "./list-api-keys";

it("limits results to unexpired keys, without credential material", async () => {
  const deps = useCaseDeps();
  const actor = await seedWorkspace((await seedUser()).id);
  const other = await seedWorkspace((await seedUser("Other user")).id);
  const { id, expiresAt } = await createApiKey(
    deps,
    actor,
    { name: "Job", scope: "notes.read", days: 1 },
    false
  );
  expect((await listApiKeys(deps, actor)).items).toEqual([
    {
      id,
      expiresAt,
      name: "Job",
      scope: "notes.read",
      userId: actor.userId,
      createdAt: deps.clock.now().toISOString(),
    },
  ]);
  expect((await listApiKeys(deps, other)).items).toEqual([]);
  expect((await listApiKeys(useCaseDeps(expiresAt), actor)).items).toEqual([]);
});
