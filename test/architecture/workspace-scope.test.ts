/**
 * Tenancy (docs/architecture/overview.md#tenancy-and-authorization): data belongs to a
 * workspace and every access goes through a workspace actor.
 * - Every table has a non-null `workspace_id`, except Better Auth's tables and the
 *   reasoned exemptions below.
 * - Every procedure of a workspace-scoped router is a `workspaceProcedure`
 *   (meta.scope "workspace") unless it acts for the user across workspaces (listed below).
 * - Every workspace procedure is called through `expectCrossWorkspaceDenied` in an API test.
 * - Use cases of workspace-scoped features take `actor: Actor` as their second parameter.
 */
import { basename } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { PROCEDURE_PATHS } from "@/server/mcp/tools";
import { appRouter } from "@/server/trpc/router";

import { filesUnder, read } from "./repo";

/** Tables without `workspace_id`, with the reason. Auth tables are found separately. */
const TABLES_WITHOUT_WORKSPACE: Readonly<Record<string, string>> = {
  container_run_quota:
    "the container demo's daily cap for the whole deployment: one counter per UTC day, no tenant data; deleting a workspace must not give its runs back",
  container_run_user_quota:
    "the container demo's per-person hourly limit across workspaces; must survive deleting a workspace, cascades with the user",
  pending_file_cleanup:
    "Temporary targeted cleanup state survives erasure; avatar and feedback prefixes are user-scoped and have no workspace. It is not user content or job history.",
  data_requests:
    "Privacy request control plane: explicit user owner and scoped subject; exports themselves enforce workspace permission.",
  erasure_records:
    "Minimal user id and timestamps deliberately survive account deletion to reapply erasure after restore.",
  privacy_erasure_lock:
    "Expiring global serialization lease protects concurrent last-admin and last-owner deletion checks.",
  workspaces: "the tenant itself; its id is what workspace_id points at",
  feedback:
    "personal correspondence sent to platform admins, never exported to a workspace owner; cascades with the sender",
  user_settings:
    "personal preferences and avatar reference across workspaces; cascades with user",
  audit_events: "platform table; workspace_id optional",
  feature_flags:
    "platform configuration, not tenant data: one switch per flag for the whole deployment",
  feature_flag_rules:
    "platform configuration, not tenant data: a rule may target a workspace by id, but belongs to the flag",
  notifications:
    "user-scoped messages; workspace_id optional; rows cascade with the workspace",
  notification_preferences:
    "a user's own settings across workspaces; rows cascade with the user",
  notification_settings:
    "a user's own settings across workspaces; rows cascade with the user",
  qa_outbox:
    "platform table: test mail to the QA suite's own addresses, kept 24 hours, belongs to no workspace",
  job_idempotency_keys:
    "platform table of the job queue: keys are per job type and payload, the workspace travels in the job envelope",
  analytics_milestones:
    "the funnel's once-per-person milestones (a feature first tried, a return), across workspaces; cascades with the user",
};

/** Routers whose procedures act inside one workspace. */
const WORKSPACE_ROUTERS = [
  "apiKeys",
  "storage",
  "workspace",
  "flags",
  "trash",
  "webhooks",
  "notes",
  "containerRuns",
] as const;

/** Procedures of those routers that act for the signed-in user, not in one workspace. */
const USER_LEVEL_PROCEDURES: Readonly<Record<string, string>> = {
  "workspace.list": "lists the user's workspaces across all of them",
  "workspace.create": "creates a new workspace; no workspace to act in yet",
  "workspace.invitations.preview":
    "shows a link's invitation to whoever holds the token, before they are a member",
  "workspace.invitations.accept":
    "joins the workspace; the user is not a member until it succeeds",
};

/** Features whose data is workspace-scoped: their use cases take an actor. */
const WORKSPACE_SCOPED_FEATURES = [
  "api-keys",
  "billing",
  "container-runs",
  "files",
  "notes",
  "trash",
  "webhooks",
  "workspaces",
] as const;

/** Files in those features that are not actor use cases, with the reason. */
const NO_ACTOR_FILES: Readonly<Record<string, string>> = {
  "webhooks/deliver-webhook.ts":
    "Queue handler resolves the endpoint from the delivery and workspace IDs.",
  "webhooks/maintain-webhooks.ts":
    "Hourly retention and requeuing of unprocessed deliveries.",
  "webhooks/dispatch-webhooks.ts":
    "Queues durable delivery intents from authorized mutations or the recovery job.",
  "webhooks/signing.ts":
    "Pure signing helper used by both the owner and the queue worker.",
  "api-keys/authenticate-api-key.ts":
    "Resolves the actor from the credential before a workspace procedure runs.",
  "files/remember-upload-cleanup.ts":
    "System cleanup intent after an authorized in-flight upload loses its exact reference; no live workspace actor remains.",
  "files/remember-erasure-storage.ts":
    "Authorized erasure preserves deleted workspace prefixes before metadata disappears.",
  "files/cleanup-storage.ts":
    "System cleanup of durable targets with fresh reference and user/workspace existence guards.",
  "files/retry-file-cleanups.ts":
    "Scheduled bounded dispatcher for durable cleanup intents, not a workspace action.",
  "files/schedule-erasure-storage.ts":
    "Successful account erasure refreshes the targeted cleanup deadline and queues it.",
  "workspaces/purge-workspace-logos.ts":
    "runs only after account/workspace deletion authorization, including old image versions",
  "workspaces/find-referenced-logo-keys.ts":
    "system/admin reconciliation reads current image references across workspaces",

  "files/find-referenced-file-keys.ts":
    "system orphan reconciliation protects keys across every workspace; not a user-facing read",
  "billing/resolve-entitlements.ts":
    "reads a workspace's billing for the gate and billing use cases, whose callers authorized it",
  "billing/assert-feature.ts":
    "called through the BillingGate by a use case that checked the actor first",
  "billing/assert-limit.ts":
    "called through the BillingGate by a use case that checked the actor first",
  "billing/record-usage.ts":
    "called through the BillingGate by a use case that checked the actor first",
  "billing/measure-metric.ts":
    "measures a workspace for assertLimit and the usage summaries, whose callers authorized it",
  "billing/get-usage-summary.ts":
    "for a member through getBillingSummary or for a platform admin",
  "billing/create-billing-gate.ts": "builds the gate, not a use case",
  "billing/start-trial.ts": "runs when a workspace is created; no actor yet",
  "billing/expire-trials.ts": "daily cron over all workspaces; no actor",
  "billing/apply-subscription-change.ts":
    "the provider's webhook; authenticated by its signature, no actor",
  "billing/assign-plan.ts": "platform admin, not a member of the workspace",
  "billing/set-addons.ts": "platform admin, not a member of the workspace",
  "billing/set-override.ts": "platform admin, not a member of the workspace",
  "billing/get-billing-overview.ts":
    "platform admin overview across all workspaces; no actor",
  "billing/get-workspace-billing.ts":
    "platform admin, not a member of the workspace",
  "files/measure-workspace-storage.ts":
    "billing's storage_bytes metric, for a workspace its caller authorized",
  "notes/count-workspace-notes.ts":
    "billing's notes metric, for a workspace its caller authorized",
  "notes/trash.ts":
    "the notes entity of the trash catalog, not a use case; the trash use cases take the actor",
  "workspaces/count-workspace-seats.ts":
    "billing's seats metric, for a workspace its caller authorized",
  "files/r2-presign.ts": "S3 signing helper, not a use case",
  "container-runs/begin-container-run-step.ts":
    "a step of the run's Workflow, which runs as the system after startContainerRun authorized the actor",
  "container-runs/store-container-run-result.ts":
    "a step of the run's Workflow, which runs as the system after startContainerRun authorized the actor",
  "container-runs/notify-container-run-finished.ts":
    "a step of the run's Workflow: notifies the person who started the run",
  "container-runs/finish-container-run.ts":
    "a step of the run's Workflow, recorded as the system",
  "container-runs/purge-container-runs.ts":
    "daily retention job over all workspaces; no actor",
  "container-runs/delete-workspace-container-runs.ts":
    "runs during account deletion for workspaces being deleted; no actor exists",
  "container-runs/find-referenced-container-run-keys.ts":
    "system orphan reconciliation protects result keys across every workspace; not a user-facing read",
  "files/delete-workspace-files.ts":
    "runs during account deletion for workspaces being deleted; no actor exists",
  "files/trash.ts":
    "the files entity of the trash catalog, not a use case; the trash use cases take the actor",
  "trash/define-trashable-entity.ts":
    "declares a trashable entity (the contract), not a use case",
  "trash/purge-expired-trash.ts":
    "daily retention job over all workspaces; no actor",
  "workspaces/resolve-actor.ts": "builds the actor",
  "workspaces/list-workspaces.ts": "the user's workspaces across all of them",
  "workspaces/create-workspace.ts": "creates a workspace; no actor yet",
  "workspaces/provision-user.ts": "runs at sign-up, before any membership",
  "workspaces/check-sign-up-allowed.ts": "runs before the user exists",
  "workspaces/prepare-user-deletion.ts":
    "acts on all of a user's memberships during account deletion",
  "workspaces/preview-invitation.ts": "for a token holder who is not a member",
  "workspaces/accept-invitation.ts": "for a user who is not a member yet",
};

const migrationSql = filesUnder("packages/features/migrations", /\.sql$/)
  .map(read)
  .join("\n");

const tables = [
  ...migrationSql.matchAll(/CREATE TABLE `([^`]+)` \(([\s\S]*?)\n\);/g),
].map(([, name, body]) => ({ name: name as string, body: body as string }));

const authTables = [
  ...read("packages/features/src/accounts/accounts.schema.ts").matchAll(
    /sqliteTable\(\s*"([^"]+)"/g
  ),
].map(([, name]) => name as string);

type ProcedureDef = { _def: { meta?: { scope?: string } } };
const procedures = appRouter._def.procedures as unknown as Record<
  string,
  ProcedureDef
>;
const scopedPaths = PROCEDURE_PATHS.filter((path) =>
  WORKSPACE_ROUTERS.some((router) => path.startsWith(`${router}.`))
);

const apiTests = filesUnder("apps/web/test/api", /\.test\.ts$/)
  .map(read)
  .join("\n");

const useCaseFiles = WORKSPACE_SCOPED_FEATURES.flatMap((feature) =>
  filesUnder(
    `packages/features/src/${feature}`,
    /^packages\/features\/src\/[^/]+\/(?!index\.ts$)[^/]+(?<!\.schema|\.test|\.integration\.test)\.ts$/
  )
);

/** The second parameter of the file's exported function: `name: Type`. */
function secondParameter(path: string): string | null {
  const source = ts.createSourceFile(
    path,
    read(path),
    ts.ScriptTarget.Latest,
    true
  );
  for (const statement of source.statements) {
    if (
      ts.isFunctionDeclaration(statement) &&
      ts
        .getModifiers(statement)
        ?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      const parameter = statement.parameters[1];
      return parameter
        ? `${parameter.name.getText(source)}: ${parameter.type?.getText(source) ?? ""}`
        : null;
    }
  }
  return null;
}

describe("workspace scope", () => {
  it("reads the tables from the migrations", () => {
    expect(tables.map((table) => table.name)).toContain("files");
    expect(authTables).toContain("user");
  });

  it.each(
    tables.filter(
      (table) =>
        !authTables.includes(table.name) &&
        !(table.name in TABLES_WITHOUT_WORKSPACE)
    )
  )("table $name has a non-null workspace_id", ({ body }) => {
    expect(
      body,
      "data belongs to a workspace: add workspace_id NOT NULL, or an exemption with a reason"
    ).toMatch(/`workspace_id` text (PRIMARY KEY )?NOT NULL/);
  });

  it("lists only real procedures as user-level", () => {
    expect(
      Object.keys(USER_LEVEL_PROCEDURES).filter(
        (path) => !scopedPaths.includes(path)
      )
    ).toEqual([]);
  });

  it.each(scopedPaths.filter((path) => !(path in USER_LEVEL_PROCEDURES)))(
    "procedure %s is a workspaceProcedure tested across workspaces",
    (path) => {
      expect(
        procedures[path]?._def.meta?.scope,
        "use workspaceProcedure (trpc/init.ts) or list it in USER_LEVEL_PROCEDURES with a reason"
      ).toBe("workspace");
      expect(
        apiTests.includes(`expectCrossWorkspaceDenied("${path}"`),
        `call expectCrossWorkspaceDenied("${path}", …) in apps/web/test/api/`
      ).toBe(true);
    }
  );

  it.each(
    useCaseFiles.filter(
      (path) => !(path.replace("packages/features/src/", "") in NO_ACTOR_FILES)
    )
  )("use case %s takes the actor second", (path) => {
    expect(
      secondParameter(path),
      `${basename(path)}: (deps, actor: Actor, input), or an exemption with a reason`
    ).toBe("actor: Actor");
  });

  it("names only real files as exemptions", () => {
    const known = useCaseFiles.map((path) =>
      path.replace("packages/features/src/", "")
    );
    expect(
      Object.keys(NO_ACTOR_FILES).filter((file) => !known.includes(file))
    ).toEqual([]);
  });
});
