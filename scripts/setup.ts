/** The first command on a clean checkout. Only built-ins before installing dependencies. */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const marker = join(root, "apps/web/.wrangler/setup-target");
const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    env: { type: "string" },
    local: { type: "boolean" },
    plan: { type: "boolean" },
    "dry-run": { type: "boolean" },
    status: { type: "boolean" },
    json: { type: "boolean" },
    resume: { type: "boolean" },
    help: { type: "boolean" },
    jurisdiction: { type: "string" },
  },
});
function usage(code: number): never {
  console.error(
    "bun run setup [--local | --env develop|staging|production] [--plan | --status] [--json] [--resume] [--jurisdiction eu]"
  );
  process.exit(code);
}
if (values.help) usage(0);
const plan = values.plan || values["dry-run"];
if ((values.local && values.env) || (plan && values.status)) usage(1);
const [saved, savedRegion] =
  values.resume && existsSync(marker)
    ? readFileSync(marker, "utf8").trim().split("\n")
    : [];
const target = values.local ? "local" : (values.env ?? saved ?? "local");
if (
  target !== "local" &&
  target !== "develop" &&
  target !== "staging" &&
  target !== "production"
)
  usage(1);
const mode = plan ? "plan" : values.status || values.json ? "status" : "apply";
const jurisdiction =
  values.jurisdiction ?? (saved === target ? savedRegion : undefined);
if (jurisdiction && (target === "local" || jurisdiction !== "eu")) usage(1);
const installed =
  existsSync(join(root, "node_modules/jsonc-parser")) &&
  existsSync(join(root, "apps/web/node_modules/.bin/wrangler"));
if (!installed && mode !== "apply") {
  const next = "bun install --frozen-lockfile";
  console.log(
    values.json
      ? JSON.stringify({
          target,
          mode,
          ready: false,
          next,
          steps: [
            { id: "install", title: "Dependencies", state: "pending", next },
          ],
        })
      : `Install dependencies before checking ${target}: ${next}`
  );
  process.exit(0);
}
if (mode === "apply") {
  if (target !== "local" && !process.stdin.isTTY) {
    console.error(
      "Remote setup needs an interactive terminal for approval. Use --plan or --status --json for automation."
    );
    process.exit(1);
  }
  mkdirSync(dirname(marker), { recursive: true });
  writeFileSync(marker, [target, jurisdiction].filter(Boolean).join("\n"));
  if (
    spawnSync("bun", ["install", "--frozen-lockfile"], {
      cwd: root,
      stdio: "inherit",
    }).status !== 0
  )
    process.exit(1);
}
const { runSetup } = await import("./setup-run");
await runSetup(target, mode, Boolean(values.json), jurisdiction);
