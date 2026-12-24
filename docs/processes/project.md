# This repository

What is special about how this repository is worked on. The general process is in [development.md](development.md) and is the same in every repository that uses it. Use when you start a change here and need the commands, the risky areas, or the place for a plan. A project made from the template edits this page and leaves the shared ones as they are.

| Question                         | Answer here                                                                                                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Where do plans live?             | In the brief for the agent, or under "What and why" in the pull request. The template has no place of its own for plans          |
| Where do I start reading?        | The [documentation index](../README.md), then [architecture/overview.md](../architecture/overview.md)                            |
| What code may I imitate?         | The closest existing code, unless it is listed in [Current state vs target](../architecture/overview.md#current-state-vs-target) |
| Which tests does a change need?  | [testing.md](../architecture/testing.md)                                                                                         |
| Where are decisions recorded?    | In [docs/decisions/](../decisions/README.md), as [adrs.md](adrs.md) says                                                         |
| How do agents work as a team?    | [agentic-workflow.md](agentic-workflow.md)                                                                                       |
| How are dependencies updated?    | [dependencies.md](dependencies.md)                                                                                               |
| How is it released and deployed? | [release.md](release.md) and [ci.md](../reference/ci.md#deploy-workflow). A merge does not deploy                                |

## Checks

| You changed               | Run                                                                      |
| ------------------------- | ------------------------------------------------------------------------ |
| Anything                  | `bun run verify` (typecheck, lint, unit and integration tests)           |
| App code or configuration | `bun run build` and `bun run budget`                                     |
| Components or stories     | `bun run test:components`                                                |
| A flow in the app         | `bun run test:e2e`; for the built site and docs `bun run test:e2e:build` |
| The database schema       | `bun run db:generate`, then `bun run db:migrate:local`                   |

CI runs all of them on every pull request and on `main` ([ci.md](../reference/ci.md#ci-jobs)). For pictures, run `bun run dev:web`.

## Done, in addition

Besides the [definition of done](development.md#definition-of-done), the code follows [architecture/overview.md](../architecture/overview.md), with no new item for "Current state vs target".

## Where docs live

| Kind         | Folder                                                    |
| ------------ | --------------------------------------------------------- |
| Guide        | `docs/guides/how-to-*.md`, `docs/start/`                  |
| Architecture | `docs/architecture/`                                      |
| Reference    | `docs/reference/`: the detail behind a guide              |
| Process      | `docs/processes/`                                         |
| Decision     | `docs/decisions/`, as [adrs.md](adrs.md) says             |
| README       | next to code (`apps/*/README.md`, `packages/*/README.md`) |
| Changelog    | `CHANGELOG.md` at the root                                |
| Skill        | `.claude/skills/<name>/SKILL.md`                          |

## Titles

Scopes: `web`, `ui`, `features`, `container`, `storybook`, `scripts`, `docs`, `process`, `ci`, `deps`, `release`.

## Risky areas

In addition to the list in [code-review.md](code-review.md#risk-tiers): new Cloudflare bindings or resources, HTTP routes and MCP tools.

## Where to search in the docs step

```bash
grep -rn "<name>" docs README.md AGENTS.md apps/*/README.md packages/*/README.md .claude apps/web/.dev.vars.example apps/web/wrangler.jsonc scripts
```

## Starter-only parts

A change to `starter-only.json` or its scripts is risky.

Some of this repository exists only for the starter's own public instance at `starter.flooper.me` and its repository: its QA automation, demos, marketing, production values. A project made from the template removes them with `bun run starter:strip` ([how-to-start-a-project.md](../guides/how-to-start-a-project.md)), which works from the manifest `starter-only.json` at the root.

- **Any new starter-only part goes into the manifest in the same PR**: a new component, or the files, settings, rate limits, secrets, CI jobs, docs, tests and tables it adds to an existing one. A component with `tables` makes the strip regenerate `0000_init` without them (`drizzle-kit generate --name init`, as before a first real deploy). Ask "would a new project built from the template delete or replace this?"; if yes, it is starter-only.
- A guide that documents a starter-only part says so with a blockquote the strip removes, starting ``> **Starter-only, removed by `starter:strip`** (`<component id>`):``.
- Prefer manifest operations that survive edits around them: settings (`wrangler`, `json`), CI jobs and steps (`ci`), doc sections (`docs`), exact text (`text`). Use a `patch` only for code edits too entangled for `text`; regenerate it when the code it edits changes (apply it to a copy with `git apply --3way`, fix the conflicts, then `git diff > scripts/starter-only/<id>.patch` on the edited files).
- A component whose PR has not landed is `"status": "pending"` with the PR it waits for; when the PR merges, list its parts and set it `active`.
- `test/architecture/starter-only.test.ts` checks that every path, setting, job, section and text the manifest names exists and every patch applies; the CI job `starter-strip` applies the default set to a scratch copy, checks the migrations match the schema and apply to a fresh local D1, and runs typecheck, lint and test there (`bun run starter:strip:check`, `--each` for every component on its own, `--all` for all at once).

## Copies of the shared pages

The shared pages, the reviewer, the picture skill, the pull request template and the title check are copied to other repositories. After a change to one of them here:

```bash
bash scripts/shared-process.sh compare <folder of a repository>...
bash scripts/shared-process.sh copy <folder of a repository>...
```

`compare` lists the files that differ and changes nothing. `copy` replaces them in the working copy, without a commit, and keeps the part of the template and of the one-page process that belongs to the repository. Both name the pages a repository writes itself (`project.md`, `review-checklists.md`, `release.md`) when one is missing. For a small repository, with one process page instead of a folder, add `--small`. It compares [small-repository.md](small-repository.md) with `docs/process.md`.
