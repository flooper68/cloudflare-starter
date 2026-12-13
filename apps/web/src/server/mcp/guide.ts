import {
  type Action,
  can,
  listAuditEvents,
  listWorkspaces,
  type WorkspaceSummary,
} from "@cloudflare-starter/features";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { Context } from "@/server/trpc/init";
import { appRouter } from "@/server/trpc/router";
import { MCP_TOOLS } from "./tools";

// Discovery only. Every tool still executes the real procedure with its own checks.
// A new workspace action must explicitly declare how the guide presents it.
const actions: Readonly<Record<string, Action>> = {
  "notes.list": "notes.read",
  "notes.get": "notes.read",
  "notes.search": "notes.read",
  "notes.create": "notes.write",
  "notes.update": "notes.write",
  "notes.comments.add": "notes.write",
  "notes.delete": "notes.delete",
  "storage.listFiles": "files.read",
  "storage.createUpload": "files.write",
  "storage.getDownloadUrl": "files.read",
  "storage.deleteFile": "files.delete",
  "trash.list": "trash.read",
  "trash.restore": "trash.restore",
  "trash.deletePermanently": "trash.purge",
  "trash.empty": "trash.purge",
  "workspace.settings": "workspace.manage",
  "workspace.update": "workspace.manage",
  "workspace.removeLogo": "workspace.manage",
  "workspace.delete": "workspace.delete",
  "workspace.transferOwnership": "ownership.transfer",
  "workspace.members.list": "members.read",
  "workspace.members.changeRole": "members.manage",
  "workspace.members.remove": "members.manage",
  "workspace.invitations.list": "invitations.read",
  "workspace.invitations.create": "invitations.manage",
  "workspace.invitations.revoke": "invitations.manage",
  "workspace.billing.summary": "billing.read",
  "workspace.billing.checkoutUrl": "billing.manage",
  "workspace.billing.portalUrl": "billing.manage",
  "apiKeys.list": "apiKeys.manage",
  "apiKeys.revoke": "apiKeys.manage",
  "webhooks.list": "webhooks.manage",
  "webhooks.remove": "webhooks.manage",
  "webhooks.redeliver": "webhooks.manage",
  "webhooks.test": "webhooks.manage",
};

function available(
  path: string,
  workspace: WorkspaceSummary | undefined,
  ctx: Context
) {
  const { workspaces, billing } = ctx.config;
  if (
    path.startsWith("workspace.billing.") &&
    (billing.mode === "off" ||
      (billing.mode !== "provider" && path !== "workspace.billing.summary"))
  )
    return false;
  if (path === "storage.createUpload" || path === "storage.getDownloadUrl")
    return false; // availability also depends on plan and storage configuration
  if (path === "workspace.create" || path === "workspace.switch")
    return workspaces.mode === "multi";
  if (path === "workspace.leave")
    return workspaces.mode === "multi" && workspace?.kind === "shared";
  if (path === "workspace.delete" && workspaces.mode !== "multi") return false;
  if (
    /^workspace\.(members|invitations|delete|transferOwnership)/.test(path) &&
    workspace?.kind !== "shared"
  )
    return false;
  if (path === "feedback.send") return ctx.config.ADMIN_PORTAL === "on";
  const action = actions[path];
  if (action) return !!workspace && can(workspace.role, action);
  return (
    path === "health.hello" ||
    path === "workspace.list" ||
    /^(account|notifications|privacy)\./.test(path)
  );
}

export const agentGuide: Context["agentGuide"] = {
  async experience(ctx, userId, workspaceId) {
    const [{ events }, memberships] = await Promise.all([
      listAuditEvents(ctx, {
        actorUserId: userId,
        action: "mcp.tool.completed",
        limit: 50,
      }),
      listWorkspaces(ctx, { userId }),
    ]);
    const current = memberships.items.find(
      (item) => item.id === (workspaceId ?? memberships.activeWorkspaceId)
    );
    if (workspaceId && !current) throw new TRPCError({ code: "NOT_FOUND" });
    const capabilities = MCP_TOOLS.filter(
      (tool) =>
        tool.procedures.length &&
        tool.procedures.every((p) => available(p, current, ctx))
    ).map(({ name, title, kind }) => ({ name, title, kind }));
    const activity = events.flatMap((event) => {
      const { clientId, tool } = event.metadata;
      if (typeof clientId !== "string" || typeof tool !== "string") return [];
      return [
        {
          clientId,
          tool,
          title: MCP_TOOLS.find((t) => t.name === tool)?.title ?? tool,
          at: Date.parse(event.occurredAt),
        },
      ];
    });
    return {
      endpoint: new URL("/mcp", ctx.config.APP_URL).href,
      local: ctx.config.APP_ENV === "local",
      activity,
      capabilities,
    };
  },
  async preview(ctx, workspaceId) {
    if (ctx.config.APP_ENV !== "local")
      throw new TRPCError({ code: "NOT_FOUND" });
    const tool = MCP_TOOLS.find(
      (tool) => tool.name === "list_notes" && tool.kind === "read"
    );
    if (!tool) throw new TRPCError({ code: "NOT_FOUND" });
    const result = await tool.run(appRouter.createCaller(ctx), {
      limit: 5,
      workspaceId,
    });
    return z
      .object({ items: z.array(z.object({ title: z.string() })) })
      .parse(result);
  },
};
