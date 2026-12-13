import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { localAnalyticsPlugins } from "../../apps/web/test/e2e/analytics-vite.mjs";

it("only pins full workspace and billing coverage in the local Playwright server", () => {
  expect(localAnalyticsPlugins(false)).toEqual([]);
  const [fixture] = localAnalyticsPlugins(true);
  expect(() =>
    fixture.apply({}, { command: "build", mode: "production" })
  ).toThrow();
  const path = "/apps/web/src/lib/env.ts";
  const source = readFileSync("." + path, "utf8");
  const transformed = fixture.transform(source, path);
  expect(transformed?.code).toContain('WORKSPACE_MODE: "multi"');
  expect(transformed?.code).toContain('BILLING: "manual"');
});
