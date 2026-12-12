import { z } from "zod";

export const API_KEY_SCOPES = ["notes.read", "notes.write"] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1).max(64),
  scope: z.enum(API_KEY_SCOPES),
  days: z.number().int().min(1).max(90),
});

/** A new procedure grants no access until explicitly listed here. Neither scope grants deletion. */
export function apiKeyAllows(scope: ApiKeyScope, path: string): boolean {
  if (["notes.list", "notes.search", "notes.get"].includes(path)) {
    return scope === "notes.read" || scope === "notes.write";
  }
  return (
    scope === "notes.write" &&
    ["notes.create", "notes.update", "notes.comments.add"].includes(path)
  );
}
