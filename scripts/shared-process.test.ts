import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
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
  mkdirSync(join(folder, "docs/processes"), { recursive: true });
  for (const page of ["project", "review-checklists", "release"])
    writeFileSync(join(folder, `docs/processes/${page}.md`), `# ${page}\n`);
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

it("reports missing files, copies them, then finds no difference", () => {
  expect(run("compare", folder)).toMatchObject({
    status: 1,
    out: expect.stringContaining("missing  docs/processes/git.md"),
  });
  expect(run("copy", folder).status).toBe(0);
  expect(run("compare", folder).status).toBe(0);
  // Without the sections that only the starter's own template has.
  expect(readFileSync(join(folder, TEMPLATE), "utf8")).toMatch(
    /<!-- Sections of this repository -->\n$/
  );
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
  const own = "\n## Release notes\n";
  appendFileSync(join(folder, TEMPLATE), own);
  const page = join(folder, "docs/process.md");
  const filled = readFileSync(page, "utf8").replace(/Fill in: .*/, "Our part.");
  writeFileSync(page, filled);

  expect(run("compare", "--small", folder).status).toBe(0);
  run("copy", "--small", folder);
  expect(readFileSync(join(folder, TEMPLATE), "utf8")).toContain(own);
  expect(readFileSync(page, "utf8")).toBe(filled);
});

it("copies again when the line before the own part ends with CRLF", () => {
  run("copy", "--small", folder);
  const page = join(folder, "docs/process.md");
  const filled = readFileSync(page, "utf8")
    .replace(/Fill in: .*/, "Our part.")
    .replace("## This repository\n", "## This repository\r\n");
  writeFileSync(page, filled);
  expect(run("copy", "--small", folder).status).toBe(0);
  expect(readFileSync(page, "utf8")).toContain("Our part.");
});

it("leaves a template alone when it cannot tell which part is the repository's", () => {
  mkdirSync(join(folder, ".github"));
  writeFileSync(join(folder, TEMPLATE), "## Ours\n");
  expect(run("copy", folder)).toMatchObject({
    status: 1,
    out: expect.stringContaining(`left alone  ${TEMPLATE}`),
  });
  expect(readFileSync(join(folder, TEMPLATE), "utf8")).toBe("## Ours\n");
});

it("names a page the repository has to write itself", () => {
  rmSync(join(folder, "docs/processes/project.md"));
  expect(run("copy", folder)).toMatchObject({
    status: 1,
    out: expect.stringContaining("to write  docs/processes/project.md"),
  });
});
