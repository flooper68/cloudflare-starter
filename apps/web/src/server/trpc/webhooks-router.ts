import {
  configureWebhook,
  listWebhooks,
  sendWebhook,
  subscribeWebhookSchema,
} from "@cloudflare-starter/features";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, workspaceProcedure } from "./init";

const endpoint = z.object({ endpointId: z.uuid() });
// Signing keys never travel through MCP or an impersonated session.
const keyProcedure = workspaceProcedure.use(({ ctx, next }) => {
  if (!ctx.session || ctx.session.impersonatedBy || ctx.agentClientId)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Manage signing keys in your own browser session.",
    });
  return next();
});
export const webhooksRouter = router({
  list: workspaceProcedure.query(({ ctx }) => listWebhooks(ctx, ctx.actor)),
  create: keyProcedure
    .input(subscribeWebhookSchema)
    .mutation(({ ctx, input }) =>
      configureWebhook(ctx, ctx.actor, { kind: "create", input })
    ),
  rotate: keyProcedure.input(endpoint).mutation(({ ctx, input }) =>
    configureWebhook(ctx, ctx.actor, {
      kind: "rotate",
      endpointId: input.endpointId,
    })
  ),
  remove: workspaceProcedure.input(endpoint).mutation(({ ctx, input }) =>
    configureWebhook(ctx, ctx.actor, {
      kind: "remove",
      endpointId: input.endpointId,
    })
  ),
  test: workspaceProcedure
    .input(endpoint)
    .mutation(({ ctx, input }) =>
      sendWebhook(ctx, ctx.actor, { endpointId: input.endpointId })
    ),
  redeliver: workspaceProcedure
    .input(z.object({ deliveryId: z.string().min(1).max(100) }))
    .mutation(({ ctx, input }) =>
      sendWebhook(ctx, ctx.actor, { deliveryId: input.deliveryId })
    ),
});
