# Run it locally

::reviewed{date="2026-12-13"}

Install Bun 1.3 or later and Node.js 24.14.1 or later for the Astro CLI. See the [project requirements](README.md#requirements). Local development simulates the database, file storage, job queue, schedules and email. You can sign in without a Cloudflare account and connect one when you [deploy](deploy.md).

::flow[Install -> Local settings -> Database -> Dev server -> Sign up]{title="Running locally: install, copy the local settings, migrate the database, start the dev server, sign up"}

:::prompt{title="Paste this into your coding agent"}
```text
Preview bun run setup --local --plan, then run bun run setup --local. Check the
JSON status, start the dev server and tell me which URL to open.
```
:::

:::byhand
```bash
bun run setup --local
bun run setup --local --status --json
bun run dev:web
```
:::

The setup command installs pinned dependencies and creates `apps/web/.dev.vars` only if missing. It generates local keys, chooses a port for the checkout, applies pending migrations and checks the schema and local settings. No GitHub or Cloudflare login is required. If interrupted, run `bun run setup --local --resume`. Use `bun run doctor --local` for diagnostics or `bun run setup:secrets` to change settings interactively.

Open the printed `APP_URL`, create an account at `/sign-up` and you land on the dashboard. Replace port 4321 in examples with the port setup printed.

::shot{id="dashboard" alt="Dashboard with workspace tools, Connections and the Get started checklist"}

## Find your way around

- Choose **Connect AI agent** and **List my notes locally** to try a workspace tool. Use **AI Agents** for connection steps and recent tool calls.
- The checklist shows steps that apply to your role and sign-in options. You can skip optional steps, restore them, or choose **Dismiss checklist** to see recent work. **Show checklist** brings it back. A first note counts when you create one yourself through the app, an assistant or a scoped script.

- Select **New note** on the dashboard to start writing. Open **Search** or press ⌘K (Ctrl+K on Windows and Linux) to find a page or search the text of a note.
- Under **Connections**, review [connected agents](../features/agents.md). Workspace owners can also create [API keys](../guides/how-to-use-api-keys.md) and try the [webhook simulator](../features/webhooks.md).
- Press `[` to collapse or expand the sidebar on desktop. On mobile, open the menu at the top left. **Settings** replaces the workspace links with personal and workspace settings. Select **Dashboard** to go back.
- Open the bell for the inbox and [notification settings](../features/notifications.md). Use **Send feedback** in the sidebar to contact the admins.
- Select **Developer demos** to browse the examples or use the shortcuts below it. The flask icon opens the same collection when the sidebar is collapsed.

## Try the parts

- **Jobs:** `/app/queue-demo` enqueues a job; the dev output shows it run, with the request's `trace_id`.
- **Schedules:** `curl "http://localhost:4321/cdn-cgi/local/scheduled?cron=17+3+*+*+*"` runs the daily ones.
- **Email:** every mail is logged and saved under `apps/web/.wrangler/tmp/email/`.
- **Agents.** A hosted client such as Claude needs a public HTTPS endpoint. Locally, `bun run test` exercises the MCP tools.

:::gotcha{title="Signed in, then bounced back to /sign-in?"}
`APP_URL` must match the browser's origin exactly, port included.
:::

:::gotcha{title="Every page answers 500"}
A required setting is missing or blank; the error names it. A blank line in `.dev.vars` unsets a value. Common causes: [troubleshooting](../reference/deployment.md#common-problems).
:::

Next: [Deploy](deploy.md), and [What it costs](what-it-costs.md).
