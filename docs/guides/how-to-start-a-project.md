# How to start a project from the starter

From this template to your own app, deployed. Use when you create a new product from the template, or when you want to know what `bun run starter:strip` removes.

## Start with one prompt

Open a coding agent (Claude Code or similar) in an empty folder, paste this, and replace `<name>` with the app's name:

```text
Create a new agent-native app called <name> from the template https://github.com/flooper68/cloudflare-starter. Read its AGENTS.md first, then follow its start-project skill (.claude/skills/start-project/SKILL.md). Ask me for each decision it needs, and before every change to my GitHub or Cloudflare account.
```

The agent follows the `start-project` skill ([.claude/skills/start-project/SKILL.md](../../.claude/skills/start-project/SKILL.md)): it checks the prerequisites (Bun, the GitHub CLI signed in, Wrangler logged in), creates your repository from the template with `gh`, strips the starter-only parts (`bun run starter:strip`), brands the app, runs the setup scripts (Cloudflare resources, auth and product settings, email, D1, secrets) and makes the first deploy. It asks you only for the decisions it needs (the name, what to keep, the product settings) and, before each one, for every change to your GitHub or Cloudflare account, listing what it will create or change. You type secrets yourself; the agent never sees them.

## Choose a preset

Use the preset closest to the product. Confirm features, data handling and deployed settings with the owner before deployment.

| Preset           | Local defaults                    | Public application                                       |
| ---------------- | --------------------------------- | -------------------------------------------------------- |
| `saas` (default) | Multiple workspaces, manual plans | Branded home, sign-in and Files, without developer links |
| `minimal`        | Personal workspaces, billing off  | The same product pages with a personal workspace         |
| `showcase`       | Multiple workspaces, manual plans | Starter landing, demos, Tasks, public docs and Storybook |

All presets retain accounts, MCP, the admin portal, Notes, API keys and webhooks. Replace Notes with your first resource when you know what people will use the app for. The showcase keeps the container demo and needs Docker for deployment. No preset carries the starter’s live account settings or automated QA by default. Local preset defaults apply when creating a fresh `.dev.vars`, leaving existing files alone.

## What the strip removes

The template carries parts that exist only for the starter's public instance at `starter.flooper.me` and its repository. They are listed, with why each exists, in [starter-only.json](../../starter-only.json):

| Component                 | Default | What goes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `qa-automation`           | strip   | All of the starter's automated QA: the suite and its journeys (`apps/web/test/qa/`, `playwright.qa.config.ts`, `scripts/qa.ts`), the QA workflow and the deploy workflow's `qa` job, and in the app the Turnstile bypass, the QA outbox, the QA admin and `/api/qa/*`, with `QA_BYPASS`, `QA_EMAIL_DOMAIN`, `RL_QA_BYPASS`, its cron entry, audit events and tests. `0000_init` is regenerated without `qa_outbox`. `--keep qa-automation` keeps it for a project that runs the automated QA on its own deployment |
| `production-instance`     | strip   | The starter's production values in `wrangler.jsonc`: route, D1 id, Turnstile site key, sender, bootstrap admin and its product settings; `SITE_URL` of `deploy:production`. Reset to placeholders the setup scripts replace                                                                                                                                                                                                                                                                                        |
| `marketing`               | strip   | The starter's changelog history (reset to an empty Unreleased), its roadmap (planned features removed, `ROADMAP` emptied), the README (reset to a plain one that points at the developer docs; its images in `docs/assets/readme` deleted), the template steps of [Start a project](../start/README.md), the docs site's repository links                                                                                                                                                                          |
| `brand-name`              | strip   | "Cloudflare Starter" as the app's name (page titles, mail sender, authenticator issuer, passkeys, MCP server, docs title), replaced by `--name`                                                                                                                                                                                                                                                                                                                                                                    |
| `developer-demos`         | strip   | The Developer demos page and the queue and email demos; the upload demo stays as the file storage UI                                                                                                                                                                                                                                                                                                                                                                                                               |
| `containers`              | strip   | `apps/container`, its guide and its scripts; the container step of the deploy scripts and the `PI_CONTAINER_SERVICE` binding; the container workflow demo switches to the fake runner                                                                                                                                                                                                                                                                                                                              |
| `starter-repo`            | strip   | The CI job that tests the strip, and `scripts/shared-process.sh`, which copies the process pages to other repositories; prints the repository conventions to adopt or drop (the runner label, the rules for titles and authorship)                                                                                                                                                                                                                                                                                 |
| `home-page-v2`            | strip   | Uses a neutral landing page and hides the showcase navigation. Production assets exclude the developer docs, Pagefind and Storybook.                                                                                                                                                                                                                                                                                                                                                                               |
| `tasks`                   | strip   | The Tasks sample board (`/app/tasks`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `notes`                   | keep    | Nothing: Notes is the worked example ([step 7](#7-keep-or-replace-the-placeholders))                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `demo-mode`               | strip   | Demo mode: the notice and banner, the sample workspace seed, the retention jobs and cron entries, its notifications, admin overview and settings, `DEMO_*` and its tests, and the public demo guide                                                                                                                                                                                                                                                                                                                |
| `container-workflow-demo` | strip   | The container workflow demo: the container-runs feature and its tables (`0000_init` regenerated), its Workflow, page, tRPC procedures and MCP tools, the `PiComputer` port, `CONTAINER_DEMO*`, `RL_CONTAINER_RUN` and its guide                                                                                                                                                                                                                                                                                    |

Things the strip does not touch: Storybook, background jobs, scheduled work, file storage, email, notifications, Google sign-in, billing and the other features. They are patterns a product may keep; removing one is in the starter's strip table ([Start a project](https://github.com/flooper68/cloudflare-starter/blob/main/docs/start/README.md#starting-a-new-project-from-this-starter)).

## Doing it by hand

The steps the agent runs, in order, for when you want to do them yourself or see what it does.

<details>
<summary>The steps, by hand</summary>

### 1. Create the repository from the template

On GitHub, **Use this template** → **Create a new repository** (or `gh repo create <owner>/<name> --template flooper68/cloudflare-starter --private --clone`). A template copy has none of the starter's history, so its first commit is yours. Then:

```bash
cd <name>
bun install
```

Update and pin the dependencies before you build on them: the pins are only as fresh as the starter's last change.

```bash
bun update --latest              # root
for d in apps/* packages/*; do (cd "$d" && bun update --latest); done
bun run verify && bun run build
```

`bunfig.toml` sets `exact = true`, so updates are written without `^`/`~`. Read the changelogs of any major bump. Two known holds: `astro check` needs TypeScript 6 until Astro supports TypeScript 7.1+, so keep `typescript` on the latest 6.x; and any peer ranges in `packages/ui` need bumping by hand ([dependencies.md](../processes/dependencies.md)). After the first deploy, set up the daily agent that keeps them current and audited ([Set up the daily trigger](../processes/dependencies.md#set-up-the-daily-trigger)).

### 2. Strip the starter-only parts

The template carries parts that exist only for the starter's public instance at `starter.flooper.me` and its repository. They are listed, with why each exists, in [starter-only.json](../../starter-only.json). `starter:strip` removes them:

```bash
bun run starter:strip --list                                   # the components, their status and default
bun run starter:strip --preset saas --yes --name "Acme" --repo-url https://github.com/acme/acme   # dry run: what it would change
bun run starter:strip --preset saas --yes --name "Acme" --repo-url https://github.com/acme/acme --apply
```

Without flags it asks about each component (Enter keeps the default). For an agent or a script: `--yes` takes the defaults, `--only <ids>` strips exactly those, `--keep <ids>` keeps some of the defaults. It is a dry run until `--apply`, and it is idempotent: run it again and it finds nothing to do. When a stripped part had tables, it regenerates `packages/features/migrations/0000_init` with `drizzle-kit generate --name init`, as the D1 guide does before a first real deploy. It edits `apps/web/wrangler.jsonc` the way the setup scripts do, keeping every comment, and turns links to the docs and sections it removed into plain text. After `--apply` it runs `bun install`, `lint:fix`, `typecheck` and `lint`, marks the components `stripped` in the manifest, and prints the next steps, including the secrets to delete (it never contacts Cloudflare or GitHub).

Without `--name` the strip uses “My app” until you choose a name. Without `--repo-url` the strip reads the GitHub origin or prints instructions. Commit the strip on its own, so the diff of what was removed stays readable.

### 3. Brand it

Edit the public name, tagline, description and optional support, privacy, terms and status links in `packages/ui/src/brand/product.json`. Use `{name}` in the tagline to follow a rename. Run `bun run starter:check` to validate the product and `bun run starter:check --production` after choosing a hostname to catch leftover example domains and mismatched routes. The checks run locally. External links are checked for format only.

Give the project its own name, tagline, mark, accent, fonts and radius in `packages/ui/src/brand/`: [how-to-define-branding.md](how-to-define-branding.md). Rename the `cloudflare-starter-*` resources in `apps/web/wrangler.jsonc` (Worker, databases, buckets, queues, datasets) now, before the next step creates them.

### 4. Set up Cloudflare, auth, email, the database and secrets

First run `bun run setup --local` and `bun run dev:web`. Confirm that you can sign up locally. No hosting account is needed. Use `bun run setup --local --status --json` to inspect progress. You can stop here and work on your first feature.

When ready to host, choose the hostname, resource names and sender. Follow [Guided setup](../start/deploy.md#guided-setup-for-a-generated-product) for the custom domain, production `SITE_URL`, Turnstile widget and Wrangler login. Review the [database upgrade notes](how-to-setup-d1.md#changing-the-schema) before applying changes to existing data.

### 5. First deploy

```bash
bun run setup --env production --plan
bun run setup --env production
```

Approve only the operations you reviewed. This interactive path checks your selected account and settings, provisions missing resources, applies migrations and checks the schema. Review the dry build and target before approving publication. The owner sets Worker secrets after the first deployment. A new Worker may return HTTP 500 until these are set.

```bash
bun run setup:secrets --env production --dry-run
bun run setup:secrets --env production
bun run setup --resume --env production
bun run test:smoke -- --env production
```

Use [Deploy](../start/deploy.md) for all manual steps and the [CI guide](../reference/ci.md#deploy-workflow) for later releases. If needed, use `bun run setup:admin --email <you> --remote --env production --dry-run` after signing up, then remove `--dry-run` once reviewed.

### 6. Decide what the starter's pages become

For minimal and SaaS, customize `apps/web/src/components/site/ProductHome.astro`. The built app keeps the developer reference locally and excludes `/docs/`, `/pagefind/` and `/_storybook/` from deployment. The showcase retains the full landing and developer site ([publish docs and landing](../reference/docs-site.md#replace-the-landing-page)).

### 7. Keep or replace the placeholders

- **Notes** is the worked example: a complete feature with its table, use cases, tRPC procedures, MCP tools, pages and tests. Build the first real feature by copying its shape ([how-to-add-a-feature.md](how-to-add-a-feature.md)), then remove Notes ([Removing Notes from a project](../reference/adding-a-feature.md#removing-notes-from-a-project)).
- **Tasks** stays with the showcase. Remove the sample board separately with `bun run starter:strip --only tasks --apply`.
- The example plans, roles and the dashboard's getting-started steps are the starter's: replace them ([how-to-configure-plans-and-billing.md](how-to-configure-plans-and-billing.md), [how-to-configure-workspaces.md](how-to-configure-workspaces.md)).
- Record the project's performance targets ([performance.md](../architecture/performance.md#targets)) and decide which ADRs it keeps ([decisions/README.md](../decisions/README.md)). From the first real deploy, migrations are additive only.

</details>

## When the strip fails

`starter:strip` refuses to run when the manifest no longer matches the code (a patch that no longer applies, for instance); it names the component. In the starter that is a bug: report it. In your project, strip that component by hand from the manifest entry, which lists every file, setting, job and doc it touches.
