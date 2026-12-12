import { expect, it } from "vitest";
import {
  addMember,
  seedUser,
  seedWorkspace,
  useCaseDeps,
} from "../../test/fixtures";
import { listWebhooks } from "./list-webhooks";

it("keeps receiver configuration and history owner-only", async () => {
  const owner = await seedWorkspace((await seedUser("Hook List")).id);
  const member = await addMember(
    owner.workspaceId,
    (await seedUser("Hook Denied")).id
  );
  await expect(
    listWebhooks({ ...useCaseDeps(), config: {} }, member)
  ).rejects.toMatchObject({ kind: "forbidden" });
});
