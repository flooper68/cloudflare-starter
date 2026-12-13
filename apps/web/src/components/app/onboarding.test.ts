import { expect, it } from "vitest";
import { type OnboardingState, onboardingSteps } from "./onboarding";

const base: OnboardingState = {
  emailVerified: false,
  canVerify: false,
  canEnroll: false,
  passkeys: false,
  required: false,
  enrolled: false,
  hasPasskey: false,
  connected: false,
  shared: false,
  canInvite: false,
  canWrite: false,
  members: 1,
  flags: {},
};
it("offers only available steps and never promises disabled enrollment", () => {
  expect(onboardingSteps(base).map((s) => s.id)).toEqual(["agent"]);
  expect(onboardingSteps({ ...base, passkeys: true }).at(-1)?.title).toBe(
    "Add a passkey"
  );
  expect(
    onboardingSteps({ ...base, canEnroll: true, required: true }).at(-1)
      ?.optional
  ).toBe(false);
});
it("counts only the credential named by the step", () => {
  expect(
    onboardingSteps({ ...base, canEnroll: true, hasPasskey: true }).at(-1)?.done
  ).toBe(false);
  expect(
    onboardingSteps({ ...base, passkeys: true, enrolled: true }).at(-1)?.done
  ).toBe(false);
  expect(
    onboardingSteps({ ...base, passkeys: true, hasPasskey: true }).at(-1)?.done
  ).toBe(true);
});
it("counts a person's first write, not seeded content or a teammate's work", () => {
  const state = { ...base, canWrite: true, canInvite: true };
  expect(onboardingSteps(state).filter((s) => s.done)).toEqual([]);
  expect(
    onboardingSteps({ ...state, flags: { note: true, invite: true } })
      .filter((s) => s.done)
      .map((s) => s.id)
  ).toEqual(["note", "invite"]);
});
