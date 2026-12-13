import { expect, it } from "vitest";
import { seedUser } from "../../test/fixtures";
import { profileDeps } from "../../test/profile-fixtures";
import { listAuditEvents } from "../audit";
import { getOnboarding } from "./get-onboarding";
import { updateOnboarding } from "./update-onboarding";

it("merges independent settings, isolates users and ignores repeats", async () => {
  const deps = profileDeps();
  const user = await seedUser();
  const other = await seedUser("Other");
  expect(await updateOnboarding(deps, user.id, "note", true)).toEqual({
    changed: true,
  });
  expect(await updateOnboarding(deps, user.id, "note", true)).toEqual({
    changed: false,
  });
  expect(
    (
      await listAuditEvents(deps, {
        action: "account.settings_updated",
        actorUserId: user.id,
      })
    ).events
  ).toHaveLength(1);
  await updateOnboarding(deps, user.id, "skip-agent", true);
  await updateOnboarding(deps, user.id, "skip-agent", false);
  expect(await getOnboarding(deps, user.id)).toEqual({
    note: true,
    "skip-agent": false,
  });
  expect(await getOnboarding(deps, other.id)).toEqual({});
});
