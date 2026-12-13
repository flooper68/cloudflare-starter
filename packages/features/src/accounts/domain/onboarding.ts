import { z } from "zod";

// Presentation preferences are editable. A product milestone is written only after
// its real operation has succeeded, including through MCP or a workspace key.
export const onboardingPreferenceSchema = z
  .object({
    flag: z.enum([
      "dismissed",
      "skip-invite",
      "skip-agent",
      "skip-two-factor",
      "skip-note",
      "started",
      "completed",
      "seen-verify-email",
      "seen-invite",
      "seen-two-factor",
      "seen-agent",
      "seen-note",
    ]),
    value: z.boolean(),
  })
  .strict();
export const onboardingMilestones: Readonly<Record<string, string>> = {
  "notes.create": "note",
  "workspace.invitations.create": "invite",
};
