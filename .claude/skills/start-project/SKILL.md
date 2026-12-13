---

name: start-project
description: Create an app from Cloudflare Starter. Choose a preset, generate a clean product, run locally, build the owner's first feature, and optionally deploy with resumable setup. Use for the starter prompt, creating a new project or explaining the strip.

---

# Start a project from Cloudflare Starter

Read `AGENTS.md`, `docs/README.md` and `docs/guides/how-to-start-a-project.md` after obtaining the template. Work in a new project. Never strip the starter's own checkout. Never start a new project inside an existing product. If an earlier run already generated the project, check its manifest and run `bun run setup --resume --status --json` to determine the next step.

## Owner controls

- Ask before each GitHub or Cloudflare change. Show the precise target account, environment, domain, resource names, records, migrations and deployment involved. Get a yes for that list. A yes for one operation never covers the next.
- Preview changes with `--plan` for setup and `--dry-run` for the individual setup scripts. A preview never authorizes applying it.
- The owner runs logins and enters secrets in their own terminal. Never collect or echo secret values. Never put them into prompts, arguments, logs, configuration files or git. If a value appears in chat, tell the owner to rotate it.
- Preserve existing work. Stop on unexplained failures and report the command and redacted reason. Never reset data as part of setup.

## 1. Confirm the outcome

Use the request to propose choices. Ask together for the remaining decisions.

1. Product name, short description, accent, first business feature and audience.
2. Preset. Recommend `minimal` for a personal application or `saas` for a team product. Use `showcase` only for an explicitly requested demonstration. Confirm which optional examples to keep.
3. Start locally or create a GitHub repository (owner, kebab-case name and private visibility recommended). A local project needs no GitHub account or Cloudflare login.
4. Production domain and sender address, or defer hosting. Ask if D1 and R2 need EU jurisdiction before creation.
5. For hosting, confirm the sign-in methods, workspace mode, sign-up policy, billing, admin portal and analytics. Offer off or manual billing unless a payment adapter is implemented.

## 2. Obtain a clean copy

Check Git, Bun 1.3+ and Node 24.14.1+. If an existing repository was created from this template for the owner, confirm it is the requested project and continue there.

- For GitHub, check `gh auth status`. Ask the owner to log in if needed. With approval, use `gh repo create <owner>/<repo> --template flooper68/cloudflare-starter --private --clone` and enter the new folder.
- For local use, download the public template archive at `https://github.com/flooper68/cloudflare-starter/archive/refs/heads/main.tar.gz` into an empty folder, unpack it without the outer directory and initialize a new local Git repository. Keep the starter license.
- Install pinned dependencies with `bun install --frozen-lockfile`. Check Docker only for projects keeping the real container demo.

## 3. Generate, brand and run locally

Preview `bun run starter:strip --yes --preset <preset> --name "<name>"` in the new project. Add `--repo-url https://github.com/<owner>/<repo>` if known and any agreed `--keep <ids>`. Show the plan. On approval, repeat with `--apply`. A second preview should find no changes.

Review the generated identity in `packages/ui/src/brand/product.json`, the mark, accent and favicon against the owner's choices. Set the intended product links. Follow `docs/guides/how-to-define-branding.md`. Make sure the Worker, databases, buckets, queues and datasets have project-specific names in `apps/web/wrangler.jsonc`. Keep dataset names in the vars and bindings identical. Run `bun run starter:check`.

Run `bun run setup --local --plan`, then `bun run setup --local`. Setup creates a local settings file only if missing, applies local migrations and checks the schema and settings. Read `bun run setup --local --status --json`. When ready, start `bun run dev:web` and give the owner the actual URL.

If a feature was requested, follow `.claude/skills/add-feature/SKILL.md` to add it or replace Notes. Before replacing anything with customer records, agree on a data migration with the owner. Demonstrate the first action in the browser and the matching agent capability. Check `bun run verify && bun run build`. Hand over here if hosting is deferred. Commit, push or publish only with approval.

## 4. Prepare the first deployment

Follow `docs/start/deploy.md`. Work from the repository root. Ask the owner to log in with Wrangler from `apps/web`. Confirm the destination account and hostname. Set the custom domain in the environment's routes and the same production origin in `SITE_URL` of `deploy:production`. Have the owner create the appropriate Turnstile widget and set the public site key. These dashboard actions need their own approvals.

Run `bun run setup --env production --plan --json`. Use `bun run setup --env production --status --json` for live read-only checks. In an interactive terminal run `bun run setup --env production` (add `--jurisdiction eu` if selected). Keep the owner at the terminal or relay each preview and wait for approval before answering yes. In a non-interactive environment, use the same individual commands shown by the plan and the manual deployment guide, each with its own preview and approval.

- The `setup-auth`, `setup-d1` and `setup-email` skills describe each part. Enter the owner's choices, review the account and approve each change independently. Wait for sender DNS configuration when needed.
- Review every pending migration before applying it. Follow the [D1 deployment order](../../../docs/guides/how-to-setup-d1.md#deploy-order). Never continue past a failed schema check.
- Before first publication, review the dry build, target Worker, route, bindings and any container deployment. A new Worker may return HTTP 500 until the owner sets required secrets immediately afterwards.
- The owner previews and runs `bun run setup:secrets --env production` in their terminal after first publication. Confirm the names requested for the configured features. APP_URL must match the target origin. A secrets update publishes a Worker version. Do not rerun it on a completed environment.

## 5. Verify and hand over

Use `bun run setup --resume --env production` until ready. Run `bun run test:smoke -- --env production` from the root. Existing Workers use the normal release workflow for later deployments. Ask the owner to verify sign-in, one business action and an agent connection. Do not create real accounts on their behalf without approval. If needed, preview and obtain approval for `bun run setup:admin --email <owner> --remote --env production` after the owner has signed up.

Report the URL, completed checks and remaining owner actions. Offer CI deployment setup via `docs/guides/how-to-setup-ci.md` and the optional dependency routine in `docs/processes/dependencies.md`. Both require separate approval.
