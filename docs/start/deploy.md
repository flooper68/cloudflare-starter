# Deploy

::reviewed{date="2026-12-13"}

Deploy the app to `develop`, `staging` or `production` on your Cloudflare account. Starting a new product from the template? Use [the start prompt](../guides/how-to-start-a-project.md) to work through these steps with a coding agent.

Preview each setup command with `--dry-run` first. Some scripts ask for settings. Others, including `setup:cloudflare` and `setup:email`, can change your account without a confirmation prompt. Review the plan before running the command without `--dry-run`.

## Guided setup for a generated product

Use the following commands at the repository root after generating your project. The default target is local. For a first remote deployment, set the hostname in the selected environment's routes, match the production `SITE_URL` in `apps/web/package.json` and configure the public Turnstile site key. Use a project-specific Worker name and resource names. Run `(cd apps/web && bunx wrangler login)` in your own terminal. If you have multiple accounts, set `CLOUDFLARE_ACCOUNT_ID` to the intended one.

```bash
bun run setup --env production --plan
bun run setup --env production --status --json
bun run setup --env production
```

- **Plan** (`--plan` or `--dry-run`) inspects local configuration without contacting the account. An unchecked step still needs a live check.
- **Status** makes read-only checks against the selected environment. Use `--json` for the target, mode, steps, next action and `ready`. JSON implies status unless explicitly planning. Inspect `ready` before proceeding. No secret values appear in this report.
- **Apply** requires an interactive terminal for remote environments. It previews the individual setup commands, checks the account and asks before changing it. Add `--jurisdiction eu` on the first run for EU resource creation. Review the database, bucket, queues, sender, migration files and deployment target. Follow the printed DNS instructions and check the schema before publishing.
- **Resume** with `bun run setup --resume`. The ignored `apps/web/.wrangler/setup-target` records only the last applied target and optional jurisdiction. Each step checks the current state again. Use an explicit `--env production` to select the target after changing machines. Declining a change or an unmet prerequisite stops the run and returns a nonzero exit code.
- **Worker secrets** come after the first deployment. A new Worker may return HTTP 500 until the owner reviews `bun run setup:secrets --env production --dry-run`, runs it without `--dry-run` and enters the settings privately. Use the same origin for `APP_URL`. Resume setup after this step.
- **Verification** matches the live health response to the active Worker version, then checks the landing, sign-in, sign-up and MCP discovery routes. Setup accepts one active version at 100% traffic. It does not publish over an active Worker. Use the normal release process to deploy later code and configuration changes. Confirm email delivery, a business action and an agent connection separately.

The guided flow assumes a custom domain and a configured sender. For workers.dev or a different hosting arrangement, use the manual steps below. Run the smoke suite after either path.


## Manual deployment

::flow[Resources -> Domain and email -> Product settings -> Migrate and deploy -> Secrets -> Verify]{title="Deploying: create the resources, set the domain and email, choose the product settings, migrate and deploy, set the secrets, verify"}

:::prompt{title="Paste this into your coding agent"}
```text
Deploy this app to <environment> on my Cloudflare account. Run every setup script with
--dry-run first and show me the plan; ask before each change to my account; I will type
the secrets myself. Then verify /health/ready and the sign-up page.
```
:::

:::byhand
1. From the repository root, run `(cd apps/web && bunx wrangler login)`. The parentheses keep your shell at the root for the setup commands.
2. **Resources:** `bun run setup:cloudflare --env production` creates the database, the bucket and the queues and writes their ids into `apps/web/wrangler.jsonc` (`--jurisdiction eu` keeps data in the EU).
3. **Domain.** Put the hostname in the environment's `routes` with `"custom_domain": true` and `"workers_dev": false`. For production, also set `SITE_URL` in the `deploy:production` script in `apps/web/package.json` to the same origin as `APP_URL`, for example `https://app.example.org`. The build uses it for canonical links, social previews and the sitemap.
4. **Email:** `bun run setup:email --domain example.com --from noreply@example.com --env production`.
5. **Product settings:** `bun run setup:auth --env production` (sign-in, two-factor, workspaces, sign-up, billing, admin portal) and `bun run setup:analytics --env production`.
6. **Turnstile:** a Managed widget for the hostname; its site key in `TURNSTILE_SITE_KEY`.
7. **Migrate and deploy** with `(cd apps/web && bunx wrangler d1 migrations apply DB --remote --env production && bun ../../scripts/check-d1-schema.ts production && bun run deploy:production)`. If you already applied an earlier version of `0000_init`, review the [upgrade instructions](../guides/how-to-setup-d1.md#changing-the-schema) first.
8. **Set secrets** from the repository root with `bun run setup:secrets --env production`. A new Worker can return HTTP 500 until the required secrets are set.

Every command with its options and why: [the deploy steps](../reference/deployment.md#deploy).
:::

:::gotcha{title="Build for the environment you deploy"}
`deploy:production` builds with `CLOUDFLARE_ENV=production`. Running `wrangler deploy --env production` on a bundle built without it deploys the develop config.
:::

## Verify

:::steps
1. **Health:** `curl -i https://<your-domain>/health/ready` answers 200 with `"status":"pass"`; point an uptime monitor at it.
2. **Sign-up:** the bot check appears and passes; sign out and in again.
3. **Public pages.** Confirm the home page and canonical links use your domain. If you publish developer docs, also open a guide from `/docs/`.
   :::

Then run the [production smoke suite](../guides/how-to-qa-a-deployment.md), and set up [deploys from GitHub](../guides/how-to-setup-ci.md).

## Reference

Every binding, var and secret, the deploy steps in full, queues and cron, and common problems: [Deployment reference](../reference/deployment.md); every setting: [Settings](../reference/settings.md).
