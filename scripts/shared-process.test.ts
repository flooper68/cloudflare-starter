import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

const SCRIPT = join(import.meta.dirname, "shared-process.sh");
const TEMPLATE = ".github/pull_request_template.md";
let folder: string;

function run(...args: string[]) {
  const result = spawnSync("bash", [SCRIPT, ...args], { encoding: "utf8" });
  return { status: result.status, out: result.stdout };
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "shared-process-"));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

it("reports missing files, copies them, then finds no difference", () => {
  expect(run("compare", folder)).toMatchObject({
    status: 1,
    out: expect.stringContaining("missing  docs/processes/git.md"),
  });
  expect(run("copy", folder).status).toBe(0);
  expect(run("compare", folder).status).toBe(0);
});

it("reports a page that was changed in the copy", () => {
  run("copy", folder);
  appendFileSync(join(folder, "docs/processes/git.md"), "More.\n");
  expect(run("compare", folder)).toMatchObject({
    status: 1,
    out: expect.stringContaining("differs  docs/processes/git.md"),
  });
});

it("keeps the repository's own template sections and own part of the page", () => {
  run("copy", "--small", folder);
  const own = "<!-- Sections of this repository -->\n\n## Release notes\n";
  appendFileSync(join(folder, TEMPLATE), own);
  const page = join(folder, "docs/process.md");
  const filled = readFileSync(page, "utf8").replace(/Fill in: .*/, "Our part.");
  writeFileSync(page, filled);

  expect(run("compare", "--small", folder).status).toBe(0);
  run("copy", "--small", folder);
  expect(readFileSync(join(folder, TEMPLATE), "utf8")).toContain(own);
  expect(readFileSync(page, "utf8")).toBe(filled);
});
