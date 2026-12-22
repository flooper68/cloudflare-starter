<p align="center">
  <a href="https://starter.flooper.me">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/logo-dark.svg">
      <img src="docs/assets/readme/logo-light.svg" alt="Starter logo" width="72" height="72">
    </picture>
  </a>
</p>

<h1 align="center">Cloudflare Starter</h1>

<h3 align="center">Ship an agent-native app today.</h3>

<p align="center">
  Build on Cloudflare with sign-in, workspaces, billing and MCP built in. Give scripts scoped access, send signed webhooks and collect feedback from your users.
</p>

<p align="center">
  <a href="https://starter.flooper.me/sign-up"><img alt="Try the demo app" src="https://img.shields.io/badge/Try_the_demo_app-0a6e62?style=for-the-badge"></a>
  <a href="https://starter.flooper.me/docs/"><img alt="Docs" src="https://img.shields.io/badge/Docs-24292f?style=for-the-badge"></a>
  <a href="https://starter.flooper.me"><img alt="Landing page" src="https://img.shields.io/badge/Landing_page-24292f?style=for-the-badge"></a>
  <a href="https://github.com/flooper68/cloudflare-starter/actions/workflows/ci.yml"><img alt="CI status" src="https://github.com/flooper68/cloudflare-starter/actions/workflows/ci.yml/badge.svg?branch=main"></a>
</p>

<p align="center">
  <a href="https://starter.flooper.me">
    <img src="docs/assets/readme/tour.webp" alt="A tour of the demo app: sign in, connect an agent, invite the team, plans, admin and health" width="800">
  </a>
</p>

## New in 1.1

Choose **Connect AI agent** on the dashboard for the in-app guide. Try a prompt from Notes, Members or Billing, then check **AI Agents → Recent activity**. [Watch the release walkthrough](https://github.com/flooper68/cloudflare-starter/blob/pr-evidence/v1.1.0/walkthrough.mp4).

Use `bun run setup --local` to install dependencies and prepare a checkout. Resume with `bun run setup --resume`. For a new product, choose the [minimal, SaaS or showcase preset](docs/guides/how-to-start-a-project.md) and describe the [first feature](docs/guides/how-to-add-a-feature.md) you want to build.

## Try a complete workflow

1. Sign up for the [demo](https://starter.flooper.me/sign-up) and select **New note** on the dashboard. Use sample data. Demo accounts expire after seven days.
2. Under **Connections**, open [API keys](docs/guides/how-to-use-api-keys.md) as a workspace owner. Give a script **Read notes** access and revoke its key when you finish.
3. Open [Webhooks](docs/features/webhooks.md), select **Simulator** and **A note is updated**, then **Add webhook**. Edit the note and check **Recent deliveries**. The public demo keeps events inside the app.
4. Select [Send feedback](docs/features/feedback.md) in the sidebar. Attach a screenshot if it helps explain your idea to the platform admins.

## What you get

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>01 · Agent-native</h3>
      <p>Connect an MCP client with the same workspace permissions as its user.</p>
      <p><sub>MCP with OAuth · a consent page · the same permissions as the user · see and disconnect agents</sub></p>
      <img src="docs/assets/readme/agents.webp" alt="An agent writes a note through MCP and it appears in the app" width="100%">
      <p><a href="https://starter.flooper.me/docs/features/agents/">Agents and MCP →</a></p>
    </td>
    <td width="50%" valign="top">
      <h3>02 · Accounts & teams</h3>
      <p>Invite teammates, assign roles and manage plan limits from the app.</p>
      <p><sub>Passkeys and two-factor · workspaces, invites and roles · plans, trials and limits · admin portal</sub></p>
      <img src="docs/assets/readme/scaffold.webp" alt="Inviting a teammate to a workspace" width="100%">
      <p><a href="https://starter.flooper.me/docs/features/workspaces/">Workspaces, roles and billing →</a></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>03 · Jobs & storage</h3>
      <p>Run background jobs, send email and store files on Cloudflare.</p>
      <p><sub>Scheduled tasks · a job queue with retries · email · file storage · feature flags · containers (demo)</sub></p>
      <img src="docs/assets/readme/platform.webp" alt="A personal data export runs in the background and becomes available to download" width="100%">
      <p><a href="https://starter.flooper.me/docs/features/jobs-and-email/">Jobs, schedules and email →</a></p>
    </td>
    <td width="50%" valign="top">
      <h3>04 · Operations</h3>
      <p>Check service health, follow a request and review product usage.</p>
      <p><sub>Cookieless analytics · logs, metrics and traces · health checks · 30-day database restore</sub></p>
      <img src="docs/assets/readme/infra.webp" alt="The admin overview with every health check passing" width="100%">
      <p><a href="https://starter.flooper.me/docs/features/observability/">Analytics, logs and health →</a></p>
    </td>
  </tr>
</table>

<details>
<summary><b>Every feature, by pillar</b></summary>

<!-- generated:features -->

63 built, 1 demo, 0 planned.

**Agent-native**

- [Agents & MCP](https://starter.flooper.me/docs/features/agents/): Agent endpoint · Agent sign-in and consent · Tokens tied to the browser · Connected agents · MCP coverage checks · Admin tools for agents · Untrusted-data wrapping · API keys
- [Built for coding agents](https://starter.flooper.me/docs/start/): AGENTS.md and the docs index · Agent skills · Setup scripts and doctor · Tests at every layer · Architecture tests · Accessible component library · Docs site with search · Smoke suite and QA checklist · CI, with optional self-hosted runners · Pinned dependencies and a bundle budget

**Accounts & teams**

- [Accounts & security](https://starter.flooper.me/docs/features/accounts/): Email, password and Google sign-in · Email verification and password reset · Passkeys · Two-factor · Fresh second factor for admin actions · Account settings · Rate-limit policies · Bot check on sign-up and sign-in · Strict security headers
- [Workspaces, billing & admin](https://starter.flooper.me/docs/features/workspaces/): Workspaces · Open or invite-only sign-up · Invitations by email · Roles from one permission map · Members page and workspace switcher · Workspace settings · Plans and usage limits · Trials · Billing off, manual or a provider · Admin portal · Impersonation · Workspace rescue
- [Privacy & data](https://starter.flooper.me/docs/features/privacy/): Data export · Account erasure · Privacy data catalog · Trash · Storage reconciliation · Audit log · Security notices

**Jobs & storage**

- [App platform](https://starter.flooper.me/docs/features/jobs-and-email/): Notes, the example feature · Command palette · Notifications · Email · File storage · Background jobs · Outgoing webhooks · Scheduled tasks · Feature flags · Typed API and a REST example · Containers _(demo)_ · Feedback

**Operations**

- [Observability & ops](https://starter.flooper.me/docs/features/observability/): Product analytics · Cookieless web analytics · Logs and error reports · Metrics and traces · Health checks · 30-day database restore

<!-- /generated:features -->

What comes next: the [roadmap](docs/roadmap.md). What changed, release by release: the [changelog](CHANGELOG.md).

</details>

## Start in one prompt

Paste this into Claude Code or your coding agent in an empty folder, with your app's name for `<name>`:

```text
Create a new agent-native app called <name> from the template https://github.com/flooper68/cloudflare-starter. Read its AGENTS.md first, then follow its start-project skill (.claude/skills/start-project/SKILL.md). Ask me for each decision it needs, and before every change to my GitHub or Cloudflare account.
```

It creates your repository from the template, strips what only the starter needs, brands the app, sets up Cloudflare and deploys, asking before every change to your accounts. [What it does](docs/guides/how-to-start-a-project.md).

## What it costs

The Workers Paid plan starts at **$5 a month**. Usage beyond the included allowances and optional services can increase your bill.

<!-- generated:costs -->

| What                  | Included every month              | Above that                                   |
| --------------------- | --------------------------------- | -------------------------------------------- |
| App, API and agents   | 10M requests                      | then $0.30 / million requests                |
| Worker CPU            | 30M CPU ms                        | then $0.02 / million CPU ms                  |
| Database              | 5 GB · 25B row reads · 50M writes | then $1 / million writes                     |
| File storage          | 10 GB · free egress               | then $0.015 / GB-month                       |
| Queue operations      | 1M queue ops                      | then $0.40 / million                         |
| Email                 | 3,000 emails                      | then $0.35 / 1,000                           |
| Analytics and metrics | 10M data points                   | not billed yet                               |
| Logs and traces       | 50 GB in · 10 GB-month stored     | then $0.25 / GB in · $0.10 / GB-month stored |
| Bot checks            | Unlimited challenges              | up to 20 widgets on Free                     |

Selected Cloudflare rates checked 12 December 2026. Domain registration and additional usage cost extra.

<!-- /generated:costs -->

[What you reach first](docs/start/what-it-costs.md)

## Read more

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/architecture/overview.md"><img src="docs/architecture/diagrams/system.svg" alt="System overview: browsers, agents and mail reach one web Worker with its database, storage, queue and schedules" width="100%"></a>
      <p><b><a href="docs/architecture/overview.md">Architecture</a></b>: one Worker, its bindings and how a request flows, in diagrams.</p>
    </td>
    <td width="50%" valign="top">
      <p><b><a href="docs/processes/agentic-workflow.md">Agentic workflow</a></b>: an orchestrator agent leads, implementers build in their own worktrees, a reviewer checks risky diffs, and you approve. With the <a href="docs/processes/agent-skills.md">skills and subagents</a> and the <a href="docs/README.md#processes">processes</a>.</p>
      <p><b><a href="docs/reference/ci.md#self-hosted-runners">Local GitHub runners</a></b> (optional): run CI on your own machine, self-hosted runners in Docker with <code>bun run runner:up</code>.</p>
      <p><b><a href="docs/start/README.md">Develop</a></b>: requirements, the first run, the scripts and deployment.</p>
      <p><b><a href="docs/README.md">All docs</a></b>: every guide, each with when to read it.</p>
    </td>
  </tr>
</table>

## Under the hood

Astro and React on Cloudflare Workers, D1 with Drizzle, R2, Queues, Cron Triggers, Email Service, Analytics Engine, Turnstile, Rate Limiting, Better Auth and tRPC, on Bun.

## Author

Built by [Přemysl Ciompa](https://flooper.me/). [More projects](https://flooper.me/projects/).

## License

[MIT](LICENSE). Projects made from the template keep this notice for the starter's code and choose their own license for theirs.
