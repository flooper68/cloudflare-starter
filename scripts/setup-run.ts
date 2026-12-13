/** Readiness and mutation adapters. Only the approval path can run an account change. */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { product } from "../packages/ui/src/brand/product";
import { planNamespaceIds, type RateLimitBinding } from "./cloudflare-plan";
import {
  ask,
  DEV_VARS,
  ENVIRONMENTS,
  type Environment,
  envBlock,
  envFlag,
  PLACEHOLDER_ID,
  ROOT,
  readDevVars,
  readWranglerConfig,
  WEB,
  wrangler,
} from "./lib";
import { queuePlan } from "./queue-plan";
import {
  checkDeployment,
  inspectSetup,
  localOrigin,
  type Mode,
  productionOrigin,
  requiredSecrets,
  type SetupStep,
  type State,
  selectedAccount,
} from "./setup-plan";
import { deployedURL } from "./smoke-args";

function run(args: string[], cwd = ROOT, env = process.env) {
  return spawnSync("bun", args, { cwd, env, stdio: "inherit" }).status === 0;
}
function passes(args: string[]) {
  return spawnSync("bun", args, { cwd: ROOT, stdio: "ignore" }).status === 0;
}
const state = (ok: boolean): State => (ok ? "done" : "pending");
const read = (file: string) => readFileSync(join(WEB, file), "utf8");

function migrations(target: "local" | Environment): SetupStep[] {
  const local = target === "local";
  const flags =
    target === "local" ? ["--local"] : ["--remote", ...envFlag(target)];
  const names = readdirSync(join(ROOT, "packages/features/migrations"))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const apply = ["x", "wrangler", "d1", "migrations", "apply", "DB", ...flags];
  return [
    {
      id: "migrate",
      requires: local ? "settings" : "resources",
      title: `Apply pending D1 migrations (${target})`,
      online: true,
      next: `Review the migration files, then run (cd apps/web && bun ${apply.join(" ")})`,
      check: () => {
        if (local && !existsSync(join(WEB, ".wrangler/state/v3/d1")))
          return "pending";
        // Wrangler's migrations list initializes its metadata table. Use SELECT for status.
        const result = wrangler([
          "d1",
          "execute",
          "DB",
          ...flags,
          "--json",
          "--command",
          "SELECT name FROM d1_migrations",
        ]);
        if (!result.ok)
          return /no such table: d1_migrations/i.test(
            result.stderr + result.stdout
          )
            ? "pending"
            : "failed";
        const applied = (
          JSON.parse(result.stdout) as { results: { name: string }[] }[]
        )[0].results;
        return state(
          names.every((name) => applied.some((row) => row.name === name))
        );
      },
      run: async () =>
        (local ||
          (await approve(
            `Apply pending migrations from ${names.join(", ")} on ${target}`
          ))) &&
        run(apply, WEB),
    },
    {
      id: "schema",
      requires: "migrate",
      title: "D1 tables, columns and indexes",
      online: true,
      next: `bun scripts/check-d1-schema.ts ${target}`,
      check: () => state(passes(["scripts/check-d1-schema.ts", target])),
    },
  ];
}

function localSteps(): SetupStep[] {
  return [
    {
      id: "settings",
      title: "Local settings",
      next: "bun run setup:secrets",
      check: () => state(existsSync(DEV_VARS)),
      run: () => run(["run", "setup:secrets", "--defaults"]),
    },
    ...migrations("local"),
    {
      id: "doctor",
      requires: "schema",
      title: "Local configuration and sign-in",
      online: true,
      next: "Check APP_URL is an origin with no trailing slash and run bun run doctor --local.",
      check: () =>
        state(
          Boolean(localOrigin(readDevVars().get("APP_URL"))) &&
            passes(["run", "doctor", "--local", "--settings-only"])
        ),
    },
  ];
}

async function approve(action: string) {
  return (
    (await ask(`${action}? Type yes to proceed, or press Enter to pause.\n> `))
      .trim()
      .toLowerCase() === "yes"
  );
}

/** Same scripts as the manual path. Preview the actual arguments before confirming. */
async function setupCommand(
  name: string,
  target: Environment,
  args: string[] = []
) {
  const command = ["run", `setup:${name}`, "--env", target, ...args];
  if (!run([...command, "--dry-run"])) return false;
  return (await approve(`Run bun ${command.join(" ")}`)) && run(command);
}

function resourcesReady(target: Environment) {
  const config = readWranglerConfig();
  const block = envBlock(config, target);
  const database = (
    block.d1_databases as { database_name: string; database_id: string }[]
  )[0];
  if (!database.database_id || database.database_id === PLACEHOLDER_ID)
    return false;
  const namespaces = (env: Environment) =>
    (envBlock(config, env).ratelimits as RateLimitBinding[] | undefined) ?? [];
  const plan = planNamespaceIds({
    env: target,
    workerName: String(config.name),
    bindings: namespaces(target),
    otherIds: ENVIRONMENTS.filter((env) => env !== target).flatMap((env) =>
      namespaces(env).map((x) => x.namespace_id ?? "")
    ),
  });
  if (plan.action !== "keep") return false;
  const info = wrangler(["d1", "info", database.database_name, "--json"]);
  if (!info.ok || JSON.parse(info.stdout).uuid !== database.database_id)
    throw new Error(
      "Cannot verify configured database in the selected account."
    );
  for (const bucket of block.r2_buckets as {
    bucket_name: string;
    jurisdiction?: string;
  }[]) {
    if (
      !wrangler([
        "r2",
        "bucket",
        "info",
        bucket.bucket_name,
        ...(bucket.jurisdiction ? ["--jurisdiction", bucket.jurisdiction] : []),
      ]).ok
    )
      return false;
  }
  return queuePlan(block).every((q) => wrangler(["queues", "info", q.name]).ok);
}

function remoteSteps(target: Environment, mode: Mode, jurisdiction?: string) {
  const config = () => envBlock(readWranglerConfig(), target);
  const vars = () => config().vars as Record<string, string>;
  const flags = envFlag(target);
  const deploy = target === "develop" ? "deploy" : `deploy:${target}`;
  const worker = String(
    config().name ?? `${readWranglerConfig().name}-${target}`
  );
  const script = JSON.parse(read("package.json")).scripts[deploy] as string;
  const route = deployedURL(config());
  const origin =
    target === "production" ? productionOrigin(route, script) : route;
  const setting = (name: string, keys: string[]): SetupStep => ({
    id: name,
    title: `Configure ${name}`,
    next: `bun run setup:${name} --env ${target} --dry-run`,
    check: () => {
      const values = vars();
      return state(
        keys.every((k) => !!values[k]) &&
          passes(["run", `setup:${name}`, "--env", target, "--dry-run"])
      );
    },
    run: () => setupCommand(name, target),
  });
  let activeVersion: string | undefined;
  const steps: SetupStep[] = [
    {
      id: "origin",
      title: "Target hostname and production SITE_URL",
      next: "Set a custom domain in apps/web/wrangler.jsonc and match production SITE_URL in apps/web/package.json.",
      check: () => state(Boolean(origin)),
    },
    {
      id: "project",
      title: "Product identity and resource names",
      next: "Run bun run starter:check and rename all starter resources before provisioning your app.",
      check: () => {
        const block = config();
        const resourceNames = [
          worker,
          ...(block.d1_databases as { database_name: string }[]).map(
            (d) => d.database_name
          ),
          ...(block.r2_buckets as { bucket_name: string }[]).map(
            (b) => b.bucket_name
          ),
          ...queuePlan(block).map((q) => q.name),
        ];
        return state(
          passes(["run", "starter:check"]) &&
            resourceNames.every(
              (name) => !name.startsWith("cloudflare-starter-")
            )
        );
      },
    },
    setting("auth", [
      "WORKSPACE_MODE",
      "SIGN_UP",
      "TWO_FACTOR",
      "PASSKEYS",
      "BILLING",
      "ADMIN_PORTAL",
    ]),
    setting("analytics", ["ANALYTICS", "WEB_ANALYTICS"]),
    setting("storage", ["STORAGE_RECONCILE"]),
    {
      id: "widget",
      title: "Turnstile settings",
      next: "Choose a widget for this hostname and put its site key in TURNSTILE_SITE_KEY.",
      check: () => {
        const v = vars();
        return state(
          v.TURNSTILE === "off" ||
            (v.TURNSTILE === "on" &&
              !!v.TURNSTILE_SITE_KEY &&
              !/^[123]x0{20}(AA|AB|BB|FF)$/.test(v.TURNSTILE_SITE_KEY))
        );
      },
    },
    {
      id: "provider",
      title: "Payment provider selection",
      next: "Choose manual or off with setup:auth, or implement projectBillingProvider before selecting provider.",
      check: () =>
        state(
          vars().BILLING !== "provider" ||
            !/function projectBillingProvider\([^)]*\)[^{]*\{\s*return null;/.test(
              read("src/server/billing-provider.ts")
            )
        ),
    },
    {
      id: "account",
      title: "Cloudflare login",
      online: true,
      next: "Sign in with (cd apps/web && bunx wrangler login). For multiple accounts, set CLOUDFLARE_ACCOUNT_ID.",
      check: () => {
        const who = wrangler(["whoami", "--json"]);
        if (!who.ok) return "pending";
        const selected = selectedAccount(
          JSON.parse(who.stdout).accounts,
          process.env.CLOUDFLARE_ACCOUNT_ID
        );
        if (
          !selected ||
          (config().account_id && config().account_id !== selected.id)
        )
          return "pending";
        // Pin child Wrangler commands to the account that was shown before approval.
        process.env.CLOUDFLARE_ACCOUNT_ID = selected.id;
        if (mode === "apply")
          console.log("Cloudflare account", selected.name, selected.id);
        return "done";
      },
    },
    {
      id: "resources",
      requires: "account",
      title: "Database, bucket, queues and rate limit namespaces",
      online: true,
      next: `Check the account and D1 ID, then run bun run setup:cloudflare --env ${target} --dry-run`,
      check: () => state(resourcesReady(target)),
      run: () =>
        setupCommand(
          "cloudflare",
          target,
          jurisdiction ? ["--jurisdiction", jurisdiction] : []
        ),
    },
    {
      id: "email",
      title: "Sender address and email binding",
      next: `bun run setup:email --env ${target} --domain <domain> --from <address> --dry-run`,
      check: () => {
        const from = vars().EMAIL_FROM;
        const allowed = (
          config().send_email as
            | { name: string; allowed_sender_addresses?: string[] }[]
            | undefined
        )?.find((b) => b.name === "EMAIL");
        return state(
          !!from &&
            !!allowed &&
            (!allowed.allowed_sender_addresses ||
              allowed.allowed_sender_addresses.includes(from))
        );
      },
      run: async () => {
        const from = await ask("Sender address (leave empty to pause) > ");
        if (!/^[\w.+-]+@[a-z0-9.-]+\.[a-z]+$/i.test(from)) return false;
        return setupCommand("email", target, [
          "--domain",
          from.split("@")[1],
          "--from",
          from,
        ]);
      },
    },
    {
      id: "identity",
      title: "Product identity and deployment configuration",
      next: `bun run starter:check${target === "production" ? " --production" : ""}`,
      check: () =>
        state(
          passes([
            "run",
            "starter:check",
            ...(target === "production" ? ["--production"] : []),
          ])
        ),
    },
    ...migrations(target),
    {
      id: "deploy",
      requires: "account",
      title: `Active deployment of ${worker}`,
      online: true,
      next: `Preview and approve ${deploy} for ${target} with bun run setup --env ${target}.`,
      check: () => {
        const deployment = wrangler([
          "deployments",
          "status",
          "--json",
          ...flags,
        ]);
        if (!deployment.ok)
          return /no deployments|not found|does not exist|10007/i.test(
            deployment.stderr + deployment.stdout
          )
            ? "pending"
            : "failed";
        const versions = JSON.parse(deployment.stdout).versions as {
          version_id: string;
          percentage: number;
        }[];
        activeVersion = versions.find(
          (version) => version.percentage === 100
        )?.version_id;
        return activeVersion ? "done" : "failed";
      },
      run: async () => {
        if (
          !run(["run", "verify"]) ||
          !run(["run", "deploy:dry-run"], WEB, {
            ...process.env,
            CLOUDFLARE_ENV: target === "develop" ? "" : target,
            SITE_URL: origin,
          })
        )
          return false;
        console.log(script);
        return (
          (await approve(
            `Publish ${worker} at ${origin} (${target}), including resources in this deploy script`
          )) && run(["run", deploy], WEB)
        );
      },
    },
    {
      id: "secrets",
      requires: "deploy",
      title: "Required Worker secret names",
      online: true,
      next: `Owner: preview with --dry-run, then run bun run setup:secrets --env ${target} in your own terminal after deployment. APP_URL must match the target.`,
      check: () => {
        const listed = wrangler([
          "secret",
          "list",
          "--format",
          "json",
          ...flags,
        ]);
        if (!listed.ok) return "unchecked";
        const names = (JSON.parse(listed.stdout) as { name: string }[]).map(
          (x) => x.name
        );
        return state(
          requiredSecrets(vars()).every((key) => names.includes(key))
        );
      },
    },
    {
      id: "verify",
      requires: "secrets",
      title: "Active Worker version, health, public pages and MCP discovery",
      online: true,
      next: `Check ${origin ?? "the configured origin"}/health/ready and the domain, then run bun run setup --env ${target} --status.`,
      check: async () =>
        origin && activeVersion
          ? state(
              await checkDeployment(origin, activeVersion, (url) =>
                fetch(url, {
                  redirect: "error",
                  signal: AbortSignal.timeout(10000),
                })
              )
            )
          : "unchecked",
    },
  ];
  return { steps, worker, origin };
}

export async function runSetup(
  target: "local" | Environment,
  mode: Mode,
  json: boolean,
  jurisdiction?: string
) {
  const remote =
    target === "local" ? null : remoteSteps(target, mode, jurisdiction);
  const steps: SetupStep[] = [
    {
      id: "install",
      title: "Dependencies installed",
      next: "bun install --frozen-lockfile",
      check: () => "done",
    },
    ...(remote?.steps ?? localSteps()),
  ];
  if (!json) {
    console.log(`${product.name} · ${target} · ${mode}`);
    if (remote)
      console.log(`${remote.worker} · ${remote.origin ?? "set a domain"}`);
  }
  const summary = await inspectSetup(
    steps,
    mode,
    json
      ? undefined
      : (step) => {
          console.log(
            `  ${step.state === "done" ? "✓" : step.state === "unchecked" ? "?" : step.state === "failed" ? "✗" : "○"} ${step.title}`
          );
          if (mode === "plan" && step.state !== "done")
            console.log(`    ${step.next}`);
        }
  );
  if (json)
    console.log(
      JSON.stringify({
        target,
        mode,
        worker: remote?.worker,
        origin:
          remote?.origin ??
          (target === "local"
            ? localOrigin(readDevVars().get("APP_URL"))
            : undefined),
        ...summary,
      })
    );
  else if (summary.ready)
    console.log(
      target === "local"
        ? `Ready. Run bun run dev:web and open ${localOrigin(readDevVars().get("APP_URL"))}.`
        : `Ready. Run bun run test:smoke -- --env ${target}.`
    );
  else
    console.log(
      `Next: ${summary.next}\nContinue with bun run setup --env ${target} --resume`
    );
  if (mode === "apply" && !summary.ready) process.exitCode = 1;
}
