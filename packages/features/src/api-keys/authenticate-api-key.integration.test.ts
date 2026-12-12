import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import {
  rows,
  seedUser,
  seedWorkspace,
  useCaseDeps,
} from "../../test/fixtures";
import { user } from "../accounts";
import { workspaceMembers } from "../workspaces";
import { authenticateApiKey } from "./authenticate-api-key";
import { createApiKey } from "./create-api-key";

const settings = {
  mode: "optional",
  trustedDeviceDays: 0,
  passkeys: false,
  emailOtp: false,
} as const;
it("rechecks expiry, owner membership, assurance, suspension and account erasure", async () => {
  const deps = useCaseDeps();
  const actor = await seedWorkspace((await seedUser()).id);
  const { token, id, expiresAt } = await createApiKey(
    deps,
    actor,
    { name: "Job", scope: "notes.read", days: 1 },
    false
  );
  const authenticate = () => authenticateApiKey(deps, token, settings);
  expect((await authenticate())?.grant).toMatchObject({
    id,
    scope: "notes.read",
    workspaceId: actor.workspaceId,
  });
  expect(
    await authenticateApiKey(deps, token, { ...settings, mode: "required" })
  ).toBeNull();
  expect(
    await authenticateApiKey(useCaseDeps(expiresAt), token, settings)
  ).toBeNull();
  await deps.db
    .update(workspaceMembers)
    .set({ role: "member" })
    .where(eq(workspaceMembers.userId, actor.userId));
  expect(await authenticate()).toBeNull();
  await deps.db
    .update(workspaceMembers)
    .set({ role: "owner" })
    .where(eq(workspaceMembers.userId, actor.userId));
  await deps.db
    .update(user)
    .set({ banned: true })
    .where(eq(user.id, actor.userId));
  expect(await authenticate()).toBeNull();
  await deps.db.delete(user).where(eq(user.id, actor.userId));
  expect(
    await rows("select id from workspace_api_keys where id = ?", id)
  ).toHaveLength(0);
});
