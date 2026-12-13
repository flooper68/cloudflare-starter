/**
 * `bun run setup:secrets [--env local|develop|staging|production] [--dry-run]`
 *
 * Asks for the web app's secrets one by one and stores them:
 *  - local: apps/web/.dev.vars (gitignored, mode 600);
 *  - an environment: Worker secrets via `wrangler secret bulk` (JSON on stdin, never in
 *    arguments or files). Note that this deploys a new version with the secrets.
 * Press Enter to skip a value (keep what is there). BETTER_AUTH_SECRET is generated
 * only if absent. Enter keeps a previously configured value. ANALYTICS_ID_SECRET is
 * generated only for a local .dev.vars without one; for a deployed environment it is
 * typed in once and Enter keeps it (a new key starts every pseudonymous id afresh).
 */
import { createHash, randomBytes } from "node:crypto";
import { parseArgs } from "node:util";

import {
  ask,
  type Environment,
  envBlock,
  envFlag,
  fail,
  parseEnvironments,
  ROOT,
  readDevVars,
  readWranglerConfig,
  wrangler,
  writeDevVars,
} from "./lib";

const { values } = parseArgs({
  options: {
    defaults: { type: "boolean" },
    env: { type: "string", default: "local" },
    "dry-run": { type: "boolean", default: false },
  },
});
const dryRun = values["dry-run"] ?? false;
const target = values.env as string;
const local = target === "local";
if (values.defaults && !local)
  fail("--defaults is only available for local development.");
const existing = local ? readDevVars() : new Map<string, string>();
// A resumed first deployment can still need other settings. Never rotate a
// previously saved signing secret just because the owner presses Enter.
if (!local && !dryRun) {
  const environments = parseEnvironments(target);
  if (environments.length !== 1) fail("Select one deployed environment.");
  const listed = wrangler([
    "secret",
    "list",
    "--format",
    "json",
    ...envFlag(environments[0]),
  ]);
  if (!listed.ok)
    fail("Deploy the Worker first. Could not check existing setting names.");
  for (const { name } of JSON.parse(listed.stdout) as { name: string }[]) {
    if (name === "BETTER_AUTH_SECRET") existing.set(name, "set");
  }
}

/** Cloudflare's published always-pass test secret; accepts only the test widget's token. */
const TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA";

/** A stable port for this checkout, 4400–4899, from a hash of its path. */
function checkoutPort(): number {
  const hash = createHash("sha256").update(ROOT).digest();
  return 4400 + (hash.readUInt16BE(0) % 500);
}

interface Secret {
  readonly name: string;
  readonly prompt: string;
  readonly hidden?: boolean;
  readonly fallback?: () => string | undefined;
}

const SECRETS: readonly Secret[] = [
  {
    name: "APP_URL",
    prompt: "Public URL of the app, no trailing slash",
    // Locally a port per checkout, so several checkouts (worktrees) can run dev servers
    // and E2E side by side; apps/web/dev-port.mjs reads it back.
    fallback: () =>
      local && !existing.get("APP_URL")
        ? `http://localhost:${checkoutPort()}`
        : undefined,
  },
  {
    name: "BETTER_AUTH_SECRET",
    prompt:
      "Better Auth secret (32+ chars; Enter keeps the current value or generates one if missing)",
    hidden: true,
    fallback: () =>
      existing.get("BETTER_AUTH_SECRET")
        ? undefined
        : randomBytes(32).toString("base64"),
  },
  {
    name: "TURNSTILE_SECRET_KEY",
    prompt:
      "Turnstile secret key (required with TURNSTILE=on; Enter locally uses Cloudflare's always-pass test secret)",
    hidden: true,
    fallback: () =>
      local && !existing.get("TURNSTILE_SECRET_KEY")
        ? TURNSTILE_TEST_SECRET
        : undefined,
  },
  {
    name: "QA_TOKEN",
    prompt:
      "QA bypass token (required with QA_BYPASS=on, 32+ chars; type the same value you store as the QA_TOKEN GitHub secret, e.g. openssl rand -hex 32; Enter keeps the current one or skips it)",
    hidden: true,
  },
  {
    name: "ANALYTICS_ID_SECRET",
    prompt:
      "Key of the pseudonymous analytics ids (32+ chars; needed with ANALYTICS=analytics-engine; locally Enter generates one; deployed, Enter keeps the current one, so type a key the first time (openssl rand -base64 32) and never rotate it)",
    hidden: true,
    // Generated only for a local .dev.vars without one. A deployed environment's secret
    // cannot be read back, so Enter keeps it: a new key would re-key every pseudonym.
    fallback: () =>
      local && !existing.get("ANALYTICS_ID_SECRET")
        ? randomBytes(32).toString("base64")
        : undefined,
  },
  {
    name: "ANALYTICS_READ_TOKEN",
    prompt:
      "Analytics read token for the admin Analytics page (optional): an account API token with Account Analytics Read only",
    hidden: true,
  },
  {
    name: "ANALYTICS_ACCOUNT_ID",
    prompt:
      "Cloudflare account id for the admin Analytics page (optional, 32 hex characters; with ANALYTICS_READ_TOKEN)",
  },
  { name: "GOOGLE_CLIENT_ID", prompt: "Google OAuth client id (optional)" },
  {
    name: "GOOGLE_CLIENT_SECRET",
    prompt: "Google OAuth client secret (optional)",
    hidden: true,
  },
  {
    name: "R2_ACCOUNT_ID",
    prompt: "R2 account id, for presigned URLs (optional)",
  },
  { name: "R2_ACCESS_KEY_ID", prompt: "R2 access key id (optional)" },
  {
    name: "R2_SECRET_ACCESS_KEY",
    prompt: "R2 secret access key (optional)",
    hidden: true,
  },
  {
    name: "R2_FILES_BUCKET_NAME",
    prompt: "R2 bucket for presigned URLs (optional)",
  },
];

const collected: Record<string, string> = {};
console.log(
  `Secrets for ${local ? "local dev (apps/web/.dev.vars)" : `environment ${target}`}.`
);
for (const secret of SECRETS) {
  const current = existing.get(secret.name);
  const hint = current ? (secret.hidden ? " [set]" : ` [${current}]`) : "";
  const answer =
    dryRun || values.defaults
      ? ""
      : await ask(`${secret.name}: ${secret.prompt}${hint}\n> `, secret.hidden);
  const value = answer || secret.fallback?.();
  if (value) collected[secret.name] = value;
}

if (collected.BETTER_AUTH_SECRET && collected.BETTER_AUTH_SECRET.length < 32) {
  fail("BETTER_AUTH_SECRET must be at least 32 characters");
}
if (
  collected.ANALYTICS_ID_SECRET &&
  collected.ANALYTICS_ID_SECRET.length < 32
) {
  fail("ANALYTICS_ID_SECRET must be at least 32 characters");
}
if (collected.QA_TOKEN && collected.QA_TOKEN.length < 32) {
  fail("QA_TOKEN must be at least 32 characters (openssl rand -hex 32)");
}

const names = Object.keys(collected);
if (dryRun) {
  console.log(`(dry run) would store: ${names.join(", ") || "nothing"}`);
} else if (local) {
  // APP_ENV=local marks local development: the only place auth links may be logged.
  writeDevVars({ APP_ENV: "local", ...collected });
  console.log(`✓ apps/web/.dev.vars: ${["APP_ENV", ...names].join(", ")}`);
} else {
  const [env] = parseEnvironments(target) as [Environment];
  // QA_BYPASS=on without QA_TOKEN fails every request of that environment: refuse to
  // leave it unset (docs/guides/how-to-configure-abuse-protection.md#qa-bypass).
  const vars = (envBlock(readWranglerConfig(), env).vars ?? {}) as Record<
    string,
    string
  >;
  if (vars.QA_BYPASS === "on" && !collected.QA_TOKEN && !dryRun) {
    const listed = wrangler([
      "secret",
      "list",
      "--format",
      "json",
      ...envFlag(env),
    ]);
    if (!listed.ok || !listed.stdout.includes('"QA_TOKEN"')) {
      fail(
        `${env} has QA_BYPASS=on but no QA_TOKEN secret: the Worker would refuse every request. Run again and enter QA_TOKEN (openssl rand -hex 32), or set QA_BYPASS to off in apps/web/wrangler.jsonc.`
      );
    }
  }
  if (names.length === 0) {
    console.log("Nothing to store.");
  } else {
    const result = wrangler(["secret", "bulk", ...envFlag(env)], {
      input: JSON.stringify(collected),
    });
    if (!result.ok) fail(result.stderr || result.stdout);
    console.log(`✓ Worker secrets (${env}): ${names.join(", ")}`);
  }
}
