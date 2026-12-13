import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import {
  auditTrail,
  rows,
  seedUser,
  sequentialIds,
  testBilling,
  useCaseDeps,
} from "../../test/fixtures";
import { createWorkspace } from "./create-workspace";

describe("createWorkspace", () => {
  it("multi mode: creates a shared workspace owned by the user and makes it active", async () => {
    const ada = await seedUser("Ada Lovelace");
    const deps = { ...useCaseDeps(), ids: sequentialIds() };
    expect(
      await createWorkspace(deps, {
        userId: ada.id,
        mode: "multi",
        name: "  Acme Robotics ",
      })
    ).toEqual({
      id: "00000000-0000-4000-8000-000000000001",
      name: "Acme Robotics",
      kind: "shared",
      role: "owner",
    });
    expect(
      deps.analytics.recorded.map((call) => [
        call.event,
        call.properties,
        call.context.userId,
        call.context.workspaceId,
      ])
    ).toEqual([
      [
        "workspaces.created",
        { kind: "shared" },
        ada.id,
        "00000000-0000-4000-8000-000000000001",
      ],
      [
        "$identify",
        { role: "owner", workspace_size: "1", plan: "unlimited" },
        ada.id,
        "00000000-0000-4000-8000-000000000001",
      ],
    ]);
    expect(await auditTrail("00000000-0000-4000-8000-000000000001")).toEqual([
      expect.objectContaining({
        action: "workspace.created",
        metadata: { kind: "shared" },
      }),
    ]);
    expect(
      await rows(
        "SELECT role, last_active_at FROM workspace_members WHERE user_id = ?",
        ada.id
      )
    ).toEqual([
      { role: "owner", last_active_at: Date.parse("2026-10-28T12:00:00Z") },
    ]);
  });

  it("is refused outside multi mode and for blank names", async () => {
    const ken = await seedUser("Ken Thompson");
    const deps = useCaseDeps();
    for (const mode of ["personal", "single"] as const) {
      await expect(
        createWorkspace(deps, { userId: ken.id, mode, name: "Acme" })
      ).rejects.toMatchObject({ name: "WorkspaceModeError" });
    }
    await expect(
      createWorkspace(deps, { userId: ken.id, mode: "multi", name: "   " })
    ).rejects.toThrow();
  });

  it("starts the new workspace's trial when billing is on", async () => {
    const ada = await seedUser("Ada Byron");
    const deps = {
      ...useCaseDeps(),
      ids: sequentialIds("eeeeeeee-0000-4000-8000-"),
      billing: testBilling("manual"),
    };
    const created = await createWorkspace(deps, {
      userId: ada.id,
      mode: "multi",
      name: "Analytical Engines",
    });
    expect(
      await rows(
        "SELECT plan_id, status FROM workspace_subscription WHERE workspace_id = ?",
        created.id
      )
    ).toEqual([{ plan_id: "pro", status: "trialing" }]);
  });
});

it("rolls back both workspace and membership on audit failure", async () => {
  const owner = await seedUser("Atomic owner");
  await env.DB.prepare(
    "CREATE TRIGGER reject_workspace BEFORE INSERT ON audit_events WHEN NEW.action='workspace.created' BEGIN SELECT RAISE(ABORT,'audit unavailable'); END"
  ).run();
  try {
    await expect(
      createWorkspace(useCaseDeps(), {
        userId: owner.id,
        mode: "multi",
        name: "Rollback",
      })
    ).rejects.toThrow();
    expect(
      await rows("SELECT id FROM workspaces WHERE created_by=?", owner.id)
    ).toEqual([]);
    expect(
      await rows(
        "SELECT user_id FROM workspace_members WHERE user_id=?",
        owner.id
      )
    ).toEqual([]);
  } finally {
    await env.DB.prepare("DROP TRIGGER reject_workspace").run();
  }
});
