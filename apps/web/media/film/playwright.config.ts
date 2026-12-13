import { defineConfig } from "@playwright/test";
import { devPort } from "../../dev-port.mjs";

const port = devPort();
const baseURL = "http://localhost:" + port;
// Per-film specs and takes stay out of version control. Rehearsals can never clear recordings.
export default defineConfig({
  testDir: "../../tmp/film",
  testMatch: "**/*.film.ts",
  workers: 1,
  reporter: "list",
  outputDir:
    process.env.E2E_RECORD === "1"
      ? "../../tmp/film-takes"
      : "../../tmp/film-rehearsal",
  timeout: 120000,
  expect: { timeout: 20000 },
  use: { baseURL, trace: "off" },
  webServer: {
    command:
      "bunx wrangler d1 migrations apply DB --local --persist-to tmp/film-state && bun run dev --ignore-lock --port " +
      port,
    cwd: new URL("../../", import.meta.url).pathname,
    env: { MEDIA_STATE_DIR: "tmp/film-state", E2E_LOCAL_TURNSTILE: "1" },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 140000,
  },
});
