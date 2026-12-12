import {
  createApiKey,
  createApiKeySchema,
  getSecurityState,
  isRecentSignIn,
  listApiKeys,
  ReauthRequiredError,
  revokeApiKey,
  SecondFactorRequiredError,
} from "@cloudflare-starter/features";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, workspaceProcedure } from "./init";

const keyManager = workspaceProcedure.use(({ ctx, next }) => {
  if (ctx.session?.impersonatedBy)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Stop impersonating before managing API keys.",
    });
  return next();
});

export const apiKeysRouter = router({
  list: keyManager.query(({ ctx }) => listApiKeys(ctx, ctx.actor)),
  create: keyManager
    .input(createApiKeySchema)
    .mutation(async ({ ctx, input }) => {
      if (
        !ctx.session ||
        !ctx.browser ||
        !isRecentSignIn(ctx.session.createdAt, ctx.clock.now())
      )
        throw new ReauthRequiredError();
      const state = await getSecurityState(ctx, {
        userId: ctx.user.id,
        sessionId: ctx.session.id,
        settings: ctx.config.security,
      });
      if (
        state.enrolled &&
        (!state.freshFactor ||
          !state.secondFactorAt ||
          !isRecentSignIn(new Date(state.secondFactorAt), ctx.clock.now()))
      )
        throw new SecondFactorRequiredError();
      ctx.browser.resHeaders.set("Cache-Control", "private, no-store");
      return createApiKey(ctx, ctx.actor, input, state.verified);
    }),
  revoke: keyManager
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => revokeApiKey(ctx, ctx.actor, input)),
});
