import {
  accountSettingsSchema,
  disconnectAgent,
  getAccountSettings,
  getOnboarding,
  listAccountSessions,
  listConnectedAgents,
  onboardingPreferenceSchema,
  removeAccountAvatar,
  revokeAccountSession,
  updateAccountSettings,
  updateOnboarding,
} from "@cloudflare-starter/features";
import { z } from "zod";
import { protectedProcedure, router, workspaceInput } from "./init";
import { securityRouter } from "./security-router";

/** Personal settings and sessions are independent of workspace membership. */
export const accountRouter = router({
  security: securityRouter,
  onboarding: router({
    get: protectedProcedure.query(({ ctx }) => getOnboarding(ctx, ctx.user.id)),
    update: protectedProcedure
      .input(onboardingPreferenceSchema)
      .mutation(({ ctx, input }) =>
        updateOnboarding(ctx, ctx.user.id, input.flag, input.value)
      ),
  }),
  settings: router({
    get: protectedProcedure.query(({ ctx }) =>
      getAccountSettings(ctx, { userId: ctx.user.id })
    ),
    update: protectedProcedure
      .input(accountSettingsSchema)
      .mutation(({ ctx, input }) =>
        updateAccountSettings(ctx, { userId: ctx.user.id, settings: input })
      ),
  }),
  sessions: router({
    list: protectedProcedure.query(async ({ ctx }) => ({
      items: await listAccountSessions(ctx, {
        userId: ctx.user.id,
        currentSessionId: ctx.session?.id,
      }),
    })),
    revoke: protectedProcedure
      .input(z.object({ sessionId: z.string().min(1).max(100) }))
      .mutation(({ ctx, input }) =>
        revokeAccountSession(
          { ...ctx, gateway: ctx.accountAuth },
          { userId: ctx.user.id, sessionId: input.sessionId }
        )
      ),
  }),
  /** OAuth (MCP) clients the person allowed: Settings › Connected agents. */
  agents: router({
    experience: protectedProcedure
      .input(workspaceInput.optional())
      .query(({ ctx, input }) =>
        ctx.agentGuide.experience(ctx, ctx.user.id, input?.workspaceId)
      ),
    preview: protectedProcedure
      .input(workspaceInput.optional())
      .query(({ ctx, input }) =>
        ctx.agentGuide.preview(ctx, input?.workspaceId)
      ),
    list: protectedProcedure.query(async ({ ctx }) => ({
      items: await listConnectedAgents(ctx, {
        userId: ctx.user.id,
        // Only a browser has a session of its own to mark; MCP calls mark their client.
        currentSessionId: ctx.session?.id ?? null,
        currentClientId: ctx.agentClientId ?? null,
      }),
    })),
    disconnect: protectedProcedure
      .input(
        z.object({
          clientId: z
            .string()
            .min(1)
            .max(200)
            .describe("The agent's clientId from list_connected_agents."),
        })
      )
      .mutation(({ ctx, input }) =>
        disconnectAgent(ctx, {
          userId: ctx.user.id,
          clientId: input.clientId,
          currentClientId: ctx.agentClientId ?? null,
        })
      ),
  }),
  removeAvatar: protectedProcedure.mutation(({ ctx }) =>
    removeAccountAvatar(ctx, { userId: ctx.user.id })
  ),
});
