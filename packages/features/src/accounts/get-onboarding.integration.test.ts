import { expect, it } from "vitest";
import { seedUser, useCaseDeps } from "../../test/fixtures";
import { getOnboarding } from "./get-onboarding";

it("defaults to no completed milestones", async () => {
  const user = await seedUser();
  expect(await getOnboarding(useCaseDeps(), user.id)).toEqual({});
});
