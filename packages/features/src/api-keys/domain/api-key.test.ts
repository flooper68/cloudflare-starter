import { expect, it } from "vitest";
import { apiKeyAllows, createApiKeySchema } from "./api-key";

it("defaults every new procedure to denied and keeps deletion out of both scopes", () => {
  for (const scope of ["notes.read", "notes.write"] as const) {
    expect(apiKeyAllows(scope, "notes.list")).toBe(true);
    for (const path of [
      "notes.delete",
      "notes.new",
      "notes",
      "admin.users.list",
      "apiKeys.create",
      "constructor",
    ])
      expect(apiKeyAllows(scope, path)).toBe(false);
  }
  expect(apiKeyAllows("notes.read", "notes.create")).toBe(false);
  expect(apiKeyAllows("notes.write", "notes.create")).toBe(true);
});
it("requires a name, an explicit narrow scope and an expiry within 90 days", () => {
  const input = { name: " Build ", days: 30, scope: "notes.read" };
  expect(createApiKeySchema.parse(input).name).toBe("Build");
  for (const bad of [{ days: 91 }, { days: 0 }, { name: " " }, { scope: "*" }])
    expect(createApiKeySchema.safeParse({ ...input, ...bad }).success).toBe(
      false
    );
});
