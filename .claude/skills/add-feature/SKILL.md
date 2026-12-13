---

name: add-feature
description: Implement a business feature in an app based on Cloudflare Starter. Use to add a workspace resource from a brief or replace the Notes example with a product feature, including its UI, MCP tools, scoped access, events, onboarding, migration and tests.
---

# Add or replace a product feature

Implement, run and verify the feature in the current project. Follow AGENTS.md, [the feature guide](../../../docs/guides/how-to-add-a-feature.md) and [the integration checklist](../../../docs/reference/adding-a-feature.md). Use the actual files as the source of truth if the project has diverged.

## Turn the brief into a contract

Infer a singular name, plural route, fields, ownership, operations, role matrix, optional plan limits, prompts, integration events and an observable first success. Decide whether this adds to the product or replaces an example. Ask only about unanswered decisions that affect data, access or behavior. For an example contract and worked replacement, read [Bookmarks](references/bookmarks.md). The contract guides ordinary TypeScript code generation. It is not a runtime dependency.

Read the target repository's current feature, router, migrations and test fixtures first. Work in a product copy for a project created from the template. Do not remove the starter's own demonstration from its upstream repository.

## Implement a working vertical slice

1. Model the resource under `packages/features/src/<plural>/`. Follow Notes for a workspace-owned resource. Create the Drizzle schema, indexes, strict input rules and domain tests. Add a barrel and register in `database.ts` and the package barrel. Use an additive migration from `bun run db:generate` and inspect the SQL. Preserve existing migration history. Run `bun run db:migrate:local`.
2. Implement the authorized operations from the contract as individual use cases. Check the actor, scope each query, handle missing records, validate input, enforce limits and commit the write and audit record together. Implement trash, restore and retention when requested. Register the table and export/erasure behavior in `data-catalog.ts`. Check the audit, workspace scope, entitlements and privacy architecture tests.
3. Register a workspace router and typed MCP tools. Provide descriptions, confirmations and effect annotations. Extend the capability mapping in `apps/web/src/server/mcp/guide.ts`, the prompt groups in `apps/web/src/components/app/agents/clients.ts`, and the first business action classification. Exercise the same procedures through the browser and MCP. For selected integrations, define the scoped key actions and outgoing event types, payloads, receiver settings and transactional delivery intents. Keep grants specific to the resource.
4. Implement list, empty, loading, error, retry, create, detail and edit views as applicable. Use the existing UI components and include stories for new reusable patterns. Register navigation, routes, page titles, palette actions and search. Put `TryWithAI` beside the main action. Make a successful domain action advance the onboarding registry. Update the account milestone map, skip/seen schema, dashboard steps and client event step allowlist together. Update analytics, plan meters, free limits and upgrade prompts as requested.
5. For **replacement**, read [Removing Notes](../../../docs/reference/adding-a-feature.md#removing-notes-from-a-project). Inventory the old routes, links, tools, grants, producers, local tool preview, meters, milestones, examples, browser fixtures and delivery subscriptions before editing. Port their coverage to the new feature. Do not silently give an existing grant access to new records. If installed data exists, agree on its mapping and compatibility period before any destructive operation. Use staged migrations. Preserve previously applied SQL. Keep historical Drizzle declarations and privacy catalog entries while their tables still exist. Review screenshot IDs and documentation assets after changing routes. Do not skip tests or erase records to complete the conversion.
6. Regenerate references with `bun run docs:reference`. Update the feature guide, docs index, QA checklist, prompt examples, app metadata and changelog. Search user-visible sources for remaining references to the retired example and exercise deep links.

## Verify the user's outcome

Write tests for the actual fields, failed validation, role and workspace boundaries, plan refusal, restoration, audit, privacy, and selected integrations. Run `bun run verify`, `bun run build`, `bun run budget`, the affected component and browser journeys and, for generated apps, `bun run starter:check`. Use a second workspace and a second user. Demonstrate a browser-created record read through MCP and the new scoped integration, observe a simulated event, and confirm the onboarding milestone. Check phone layout and keyboard access. Report commands, evidence, remaining decisions and required upgrades. Follow the repository's shipping rules for account or deployment changes.
