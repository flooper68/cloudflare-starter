export type OnboardingId =
  | "agent"
  | "note"
  | "invite"
  | "two-factor"
  | "verify-email";
export interface OnboardingState {
  emailVerified: boolean;
  canVerify: boolean;
  canEnroll: boolean;
  passkeys: boolean;
  required: boolean;
  enrolled: boolean;
  hasPasskey: boolean;
  connected: boolean;
  shared: boolean;
  canInvite: boolean;
  canWrite: boolean;
  members: number;
  flags: Record<string, boolean>;
}
interface Step {
  id: OnboardingId;
  title: string;
  detail: string;
  done: boolean;
  optional: boolean;
}
export function onboardingSteps(state: OnboardingState) {
  const steps: Step[] = [];
  if (state.emailVerified || state.canVerify)
    steps.push({
      id: "verify-email",
      title: "Verify your email",
      detail: "Get password resets and notifications at this address.",
      done: state.emailVerified,
      optional: false,
    });
  if (state.canWrite)
    steps.push({
      id: "note",
      title: "Write your first note",
      detail: "Save an idea and try finding it with Search.",
      done: !!state.flags.note,
      optional: true,
    });
  steps.push({
    id: "agent",
    title: "Connect an AI agent",
    detail: "Try a task with your assistant using your account permissions.",
    done: state.connected || !!state.flags["seen-agent"],
    optional: true,
  });
  if (state.canInvite)
    steps.push({
      id: "invite",
      title: "Invite a teammate",
      detail: state.shared
        ? "Share this workspace with someone."
        : "Start a shared workspace and invite someone to it.",
      done: state.shared
        ? state.members > 1 || !!state.flags.invite
        : !!state.flags.invite,
      optional: true,
    });
  if (state.canEnroll || state.passkeys)
    steps.push({
      id: "two-factor",
      title: state.canEnroll
        ? "Turn on two-factor authentication"
        : "Add a passkey",
      detail: state.canEnroll
        ? "Protect your account with an authenticator app."
        : "Use a passkey to sign in on this device.",
      done: state.canEnroll ? state.enrolled : state.hasPasskey,
      optional: !state.required,
    });
  return steps;
}
