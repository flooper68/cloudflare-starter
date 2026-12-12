import { describe, expect, it } from "vitest";
import { MCP_TOOLS } from "@/server/mcp/tools";
import {
  browserCallerFor,
  callerFor,
  expectCrossWorkspaceDenied,
  inviteByMail,
  signUp,
} from "./helpers";

const endpointId = "00000000-0000-4000-8000-000000000001";
const subscription = {
  url: "https://example.invalid/webhook",
  events: ["note.created" as const],
};

describe("outgoing webhooks", () => {
  it("limits key issuance to the owner's own browser and lists no signing material over MCP", async () => {
    const owner = await signUp("Wendy Owner", "wendy@hooks.test");
    const member = await signUp("May Member", "may@hooks.test");
    const { caller } = browserCallerFor(owner);
    const { id: workspaceId } = await caller.workspace.create({ name: "Acme" });
    const token = await inviteByMail(owner, workspaceId, member.email);
    await callerFor(member).workspace.invitations.accept({ token });
    await expect(
      browserCallerFor(member).caller.webhooks.list({ workspaceId })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      browserCallerFor(member).caller.webhooks.create({
        workspaceId,
        ...subscription,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      callerFor(owner).webhooks.create({ workspaceId, ...subscription })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller.webhooks.create({
        workspaceId,
        ...subscription,
        url: "https://example.org/other",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const created = await caller.webhooks.create({
      workspaceId,
      ...subscription,
    });
    const ref = { workspaceId, endpointId: created.id };
    expect(created.secret).toMatch(/^whsec_/);
    const rotated = await caller.webhooks.rotate(ref);
    expect(rotated.secret).not.toBe(created.secret);
    await expect(callerFor(owner).webhooks.rotate(ref)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const test = await caller.webhooks.test(ref);
    const snapshot = await caller.webhooks.list({ workspaceId });
    expect(snapshot.deliveries[0]).toMatchObject({
      id: test.id,
      event: "webhook.test",
    });
    const tool = MCP_TOOLS.find((t) => t.name === "list_webhooks");
    expect(await tool?.run(callerFor(owner), { workspaceId })).toEqual(
      snapshot
    );
    expect(JSON.stringify(snapshot)).not.toContain("whsec_");
    await expect(
      caller.webhooks.redeliver({ workspaceId, deliveryId: "missing" })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await caller.webhooks.remove(ref);
    expect(
      (await caller.webhooks.list({ workspaceId })).deliveries
    ).toHaveLength(0);
  });
  it("refuses other workspaces before looking up an endpoint or delivery", async () => {
    await expectCrossWorkspaceDenied("webhooks.list", {});
    await expectCrossWorkspaceDenied("webhooks.create", subscription);
    await expectCrossWorkspaceDenied("webhooks.rotate", { endpointId });
    await expectCrossWorkspaceDenied("webhooks.remove", { endpointId });
    await expectCrossWorkspaceDenied("webhooks.test", { endpointId });
    await expectCrossWorkspaceDenied("webhooks.redeliver", {
      deliveryId: "other",
    });
  });
});
