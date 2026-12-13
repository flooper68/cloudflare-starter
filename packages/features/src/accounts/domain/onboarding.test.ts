import { expect, it } from "vitest";
import { onboardingPreferenceSchema } from "./onboarding";

it("accepts known preferences and rejects free-form values and product milestone edits", () => {
  const valid = { flag: "skip-agent", value: true };
  expect(onboardingPreferenceSchema.parse(valid)).toEqual(valid);
  for (const bad of [
    { ...valid, flag: "note" },
    { ...valid, flag: "invite" },
    { ...valid, value: "yes" },
    { ...valid, other: true },
  ]) {
    expect(onboardingPreferenceSchema.safeParse(bad).success).toBe(false);
  }
});
