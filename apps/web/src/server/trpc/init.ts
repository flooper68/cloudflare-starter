import {
  type AccountAuthGateway,
  type Actor,
  type AdminActor,
  type AdminAuthGateway,
  type AnalyticsReadSettings,
  type ApiKeyGrant,
  apiKeyAllows,
  type BillingGate,
  type BillingProvider,
  type Clock,
  type ContainerRunWorkflows,
  type Database,
  type DemoRuntime,
  DomainError,
  type EmailService,
  type ErrorReporter,
  enforceRateLimit,
  FEATURE_TRIAL_PROCEDURES,
  type FeatureFlagStore,
  type FeatureFlags,
  findAdminAccess,
  getSecurityState,
  type HealthResponseBody,
  type Ids,
  isRecentSignIn,
  type JobQueue,
  type Logger,
  type Metrics,
  mutationPolicy,
  type Notify,
  onboardingMilestones,
  type ProductAnalytics,
  type R2Config,
  type RateLimiter,
  ReauthRequiredError,
  type RequestContext,
  recordFeatureTried,
  requirePermission,
  resolveActor,
  SecondFactorRequiredError,
  type Tracer,
  type TriedFeature,
  updateOnboarding,
} from "@cloudflare-starter/features";
import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";

import type { FeatureConfig, RequiredAppConfig } from "@/lib/config";
import type { BrowserExchange } from "@/server/admin-auth-gateway";
import { secondsSince } from "@/server/instrumentation";

import { toTrpcError } from "./domain-errors";

export interface Context {
  readonly db: Database;
  readonly clock: Clock;
  readonly ids: Ids;
  readonly config: RequiredAppConfig;
  readonly email: FeatureConfig<EmailService>;
  readonly r2: FeatureConfig<R2Config>;
  readonly jobQueue: JobQueue;
  /** The request (or MCP call) this procedure runs for; its trace id is the error reference. */
  readonly requestContext: RequestContext;
  /** Logger bound to the request context. */
  readonly logger: Logger;
  readonly errors: ErrorReporter;
  /** Tracer bound to the request context: procedure spans are its children. */
  readonly tracer: Tracer;
  readonly metrics: Metrics;
  /** The FILES binding, for use cases that delete objects. */
  readonly bucket: R2Bucket;
  /** Feature-flag provider: procedures pass it to `evaluateFlag` / use cases, never call it. */
  readonly flags: FeatureFlags;
  /** The provider's store (FEATURE_FLAGS=d1), null otherwise. */
  readonly flagStore: FeatureFlagStore | null;
  /** Starts a container run's Workflow (the container workflow demo). */
  readonly containerRunWorkflows: ContainerRunWorkflows;
  /** Sends a notification (the notifications feature's `notify` on the job queue). */
  readonly notify: Notify;
  /** Outgoing mail of the deployment; `emailOut.enabled` is false without EMAIL/EMAIL_FROM. */
  readonly emailOut: EmailService;
  /** Edge rate limits; every mutation counts against its policy (limitMutations). */
  readonly rateLimiter: RateLimiter;
  /**
   * The QA admin's address while QA_BYPASS=on, else null: no other `qa+admin@` account is
   * an admin (server/qa-admin.ts).
   */
  readonly qaAdminEmail: string | null;
  /** Product analytics of this request; use cases track with `trackEvent`. */
  readonly analytics: ProductAnalytics;
  /** What the admin portal's analytics report reads from (server/analytics-read.ts). */
  readonly analyticsRead: () => AnalyticsReadSettings;
  /** Entitlement checks and usage counting for use cases (BILLING). */
  readonly billing: BillingGate;
  /** Checkout, portal and webhooks; noop unless BILLING=provider. */
  readonly billingProvider: BillingProvider;
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly name: string;
  } | null;
  /** The cookie session of a web request; null for MCP calls and anonymous requests. */
  readonly session: SessionInfo | null;
  readonly apiKey?: ApiKeyGrant;
  readonly authSessionId?: string | null;
  /** The OAuth client (`azp`) of an MCP call's access token; absent for web requests. */
  readonly agentClientId?: string | null;
  /** The web request's headers in and response headers out; null for MCP calls. */
  readonly browser: BrowserExchange | null;
  /** The admin portal's way into Better Auth (server/admin-auth-gateway.ts). */
  readonly adminAuth: AdminAuthGateway;
  readonly accountAuth: AccountAuthGateway;
  /**
   * Runs the readiness checks of this deployment now, with the admin detail
   * (server/health.ts): a live check, nothing stored.
   */
  readonly agentGuide: {
    experience: (
      ctx: Context,
      userId: string,
      workspaceId?: string
    ) => Promise<{
      local: boolean;
      endpoint: string;
      activity: { clientId: string; tool: string; at: number; title: string }[];
      capabilities: { name: string; title: string; kind: string }[];
    }>;
    preview: (
      ctx: Context,
      workspaceId?: string
    ) => Promise<{ items: { title: string }[] }>;
  };
  readonly readiness: () => Promise<HealthResponseBody>;
  /** DEMO_MODE with its retention policy (server/demo.ts). */
  readonly demo: DemoRuntime;
}

/** What procedures read from the Better Auth session. */
export interface SessionInfo {
  readonly id?: string;
  /** When this session was created: the sign-in time, for recent-sign-in checks. */
  readonly createdAt: Date;
  /** The admin impersonating the user in this session, if it is an impersonation. */
  readonly impersonatedBy: string | null;
}

/**
 * Procedure metadata. `scope: "workspace"` marks a procedure that acts inside one
 * workspace (set by `workspaceProcedure`); test/architecture/workspace-scope.test.ts
 * requires it on every procedure of the workspace-scoped routers.
 */
export interface Meta {
  readonly scope?: "workspace";
}

const t = initTRPC
  .context<Context>()
  .meta<Meta>()
  .create({
    /**
     * Internal errors carry `data.reference` (the trace id) so users can quote it, and a
     * generic message: the cause (a driver error, a stack frame) goes to the error report,
     * never to the client.
     */
    errorFormatter({ shape, error, ctx }) {
      const internal = error.code === "INTERNAL_SERVER_ERROR";
      // tRPC adds `stack` whenever NODE_ENV is not "production", which includes built
      // Workers; stacks belong in error reports, never in responses.
      const { stack: _stack, ...data } = shape.data;
      return {
        ...shape,
        message: internal ? "Internal error" : shape.message,
        data: {
          ...data,
          reference: internal && ctx ? ctx.requestContext.traceId : undefined,
          // A use case's stable error code (NOT_A_WORKSPACE_MEMBER), for clients to branch on.
          appCode:
            error.cause instanceof DomainError ? error.cause.code : undefined,
          // The domain kind and its facts (limit_reached: metric, limit, upgrade options).
          domain:
            error.cause instanceof DomainError
              ? { kind: error.cause.kind, details: error.cause.details }
              : undefined,
        },
      };
    },
  });

/**
 * Every procedure call (from the web app or an MCP tool) runs in its own span, a child of
 * the request's span (or of the MCP tool's span), and is one measurement of
 * `rpc.server.call.duration` with its tRPC error code as `error.type`. Inside, the request
 * context, logger and tracer are bound to the procedure's span, so its logs and error
 * reports carry that span id. The one place use cases get tracing: they are never
 * instrumented themselves.
 */
const instrument = t.middleware(async ({ ctx, next, path, type }) => {
  const started = ctx.clock.now();
  return ctx.tracer.startActiveSpan(
    path,
    { "rpc.system.name": "trpc", "rpc.method": path, "app.trpc.type": type },
    async (span) => {
      const result = await next({
        ctx: {
          requestContext: span.context,
          logger: ctx.logger.withContext(span.context),
          tracer: ctx.tracer.withContext(span.context),
        },
      });
      const errorType = result.ok ? undefined : result.error.code;
      if (errorType) span.setAttribute("error.type", errorType);
      if (errorType === "INTERNAL_SERVER_ERROR")
        span.setStatus({ code: "error", message: "Internal error" });
      ctx.metrics
        .histogram("rpc.server.call.duration")
        .record(secondsSince(ctx.clock, started), {
          "rpc.system.name": "trpc",
          "rpc.method": path,
          "error.type": errorType,
        });
      return result;
    }
  );
});

/** Reports unexpected failures (anything that stays INTERNAL_SERVER_ERROR) once, with context. */
const reportInternalErrors = t.middleware(async ({ ctx, next, path, type }) => {
  const result = await next();
  if (!result.ok && result.error.code === "INTERNAL_SERVER_ERROR") {
    ctx.errors.capture(result.error.cause ?? result.error, ctx.requestContext, {
      "rpc.system.name": "trpc",
      "rpc.method": path,
      "app.trpc.type": type,
    });
  }
  return result;
});

/** Turns DomainErrors thrown by use cases into tRPC errors (see domain-errors.ts). */
const mapDomainErrors = t.middleware(async ({ next }) => {
  const result = await next();
  if (!result.ok) throw toTrpcError(result.error);
  return result;
});

/**
 * Every mutation counts against its policy (PROCEDURE_POLICIES, default mutation.user),
 * by user, or by IP when anonymous. Refusals become TOO_MANY_REQUESTS.
 */
const limitMutations = t.middleware(async ({ ctx, type, path, next }) => {
  const policy = type === "mutation" ? mutationPolicy(path) : null;
  if (policy) {
    await enforceRateLimit(ctx, {
      policy,
      subject: { userId: ctx.user?.id ?? null, ip: ctx.requestContext.ip },
    });
  }
  return next();
});

/**
 * The funnel's "tried a feature" milestone (FEATURE_TRIAL_PROCEDURES): after a successful
 * mutation of a signed-in person, and for any call from an MCP client (an agent is
 * connected). Once per person and feature; never fails the call.
 */
const recordFeatureTrials = t.middleware(async ({ ctx, type, path, next }) => {
  const result = await next();
  if (!result.ok || !ctx.user) return result;
  const flag = onboardingMilestones[path];
  if (type === "mutation" && flag && !ctx.session?.impersonatedBy) {
    try {
      await updateOnboarding(ctx, ctx.user.id, flag, true);
    } catch (error) {
      ctx.logger.warn("onboarding.progress_failed", { error });
    }
  }
  const features = new Set<TriedFeature>();
  const feature = type === "mutation" ? FEATURE_TRIAL_PROCEDURES[path] : null;
  if (feature) features.add(feature);
  if (ctx.agentClientId) features.add("agents");
  for (const tried of features) {
    await recordFeatureTried(
      ctx,
      { ...ctx.requestContext, userId: ctx.user.id },
      tried
    );
  }
  return result;
});

export const router = t.router;
export const publicProcedure = t.procedure
  .use(instrument)
  .use(reportInternalErrors)
  .use(mapDomainErrors)
  .use(({ ctx, path, next }) => {
    // Default-deny on the shared base, including public, admin and future procedures.
    if (ctx.apiKey && !apiKeyAllows(ctx.apiKey.scope, path))
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "This API key does not allow this action.",
      });
    return next();
  })
  .use(limitMutations)
  .use(recordFeatureTrials);

export const signedInProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Sign in to access this resource",
    });
  }

  return next({ ctx: { ...ctx, user: ctx.user } });
});

/** Every protected procedure validates current, user-bound assurance, not cached enrollment. */
export const protectedProcedure = signedInProcedure.use(
  async ({ ctx, next }) => {
    // An API key is an independent credential checked against current policy at authentication.
    if (ctx.apiKey || ctx.config.security.mode === "off") return next();
    const state = await getSecurityState(ctx, {
      userId: ctx.user.id,
      sessionId: ctx.authSessionId ?? ctx.session?.id,
      settings: ctx.config.security,
    });
    if ((ctx.authSessionId || ctx.session?.id) && !state.sessionValid)
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "Session expired. Sign in again.",
      });
    if (state.decision !== "allowed")
      throw new SecondFactorRequiredError(
        state.decision === "enrollment_required"
      );
    return next();
  }
);

/**
 * The input every workspace procedure accepts: the workspace to act in. Without it the
 * user's default applies (their only workspace in personal and single mode, the one they
 * switched to last in multi mode), the same for the web app and MCP clients.
 */
export const workspaceInput = z.object({
  workspaceId: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .describe(
      "The workspace to act in (see list_workspaces). Omit to use the user's current workspace."
    ),
});

/**
 * A protected procedure inside one workspace: resolves `ctx.actor` (the user, the
 * workspace and their role there) before the procedure runs. A workspace the user is not
 * a member of is NOT_FOUND. Use cases take the actor and check `can()`.
 */
export const workspaceProcedure = protectedProcedure
  .meta({ scope: "workspace" })
  .input(workspaceInput)
  .use(async ({ ctx, input, next }) => {
    if (
      ctx.apiKey &&
      input.workspaceId !== undefined &&
      input.workspaceId !== ctx.apiKey.workspaceId
    )
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Workspace not found",
      });
    const actor: Actor = await resolveActor(ctx, {
      userId: ctx.user.id,
      mode: ctx.config.workspaces.mode,
      workspaceId: ctx.apiKey?.workspaceId ?? input.workspaceId,
    });
    if (ctx.apiKey) requirePermission(actor, "apiKeys.manage");
    // Logs and error reports of this procedure name the workspace it acted in.
    const requestContext = {
      ...ctx.requestContext,
      workspaceId: actor.workspaceId,
    };
    return next({
      ctx: {
        ...ctx,
        actor,
        requestContext,
        logger: ctx.logger.withContext(requestContext),
      },
    });
  });

/** The answer for anyone who is not an admin, or when the portal is off: nothing here. */
function notFound(): TRPCError {
  return new TRPCError({ code: "NOT_FOUND", message: "Not found" });
}

/**
 * The gate of every `admin.*` procedure: ADMIN_PORTAL=on and the user is a platform admin
 * (role admin, not suspended), read from D1 on every call so a demotion or suspension takes
 * effect at once. Anything else, anonymous included, is NOT_FOUND: the portal does not
 * reveal that it exists. Exported as the marker test/architecture/admin-procedures.test.ts
 * looks for.
 */
export const requireAdmin = t.middleware(async ({ ctx, next }) => {
  if (ctx.config.ADMIN_PORTAL !== "on" || !ctx.user) throw notFound();
  const access = await findAdminAccess(ctx, {
    userId: ctx.user.id,
    qaAdminEmail: ctx.qaAdminEmail,
    sessionCreatedAt: ctx.session?.createdAt ?? null,
  });
  if (!access.isAdmin) throw notFound();
  const state = await getSecurityState(ctx, {
    userId: ctx.user.id,
    sessionId: ctx.authSessionId ?? ctx.session?.id,
    settings: ctx.config.security,
  });
  if ((ctx.authSessionId || ctx.session?.id) && !state.sessionValid)
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Session expired. Sign in again.",
    });
  if (state.decision !== "allowed")
    throw new SecondFactorRequiredError(
      state.decision === "enrollment_required"
    );
  const admin: AdminActor = { userId: ctx.user.id };
  return next({
    ctx: { ...ctx, user: ctx.user, admin, lastSignInAt: access.lastSignInAt },
  });
});

/** Procedures of the admin portal (`admin.*`): see requireAdmin. */
export const adminProcedure = publicProcedure.use(requireAdmin);

/**
 * Destructive actions by enrolled administrators require a recent explicit factor.
 * A remembered device grants normal access, but cannot satisfy this fresh-factor gate.
 */
export async function requireAdminSecondFactor(
  ctx: Context & { readonly admin: AdminActor }
): Promise<void> {
  if (ctx.config.security.mode === "off") return;
  const state = await getSecurityState(ctx, {
    userId: ctx.admin.userId,
    sessionId: ctx.authSessionId ?? ctx.session?.id,
    settings: ctx.config.security,
  });
  if (
    state.enrolled &&
    (!state.freshFactor ||
      !state.secondFactorAt ||
      !isRecentSignIn(new Date(state.secondFactorAt), ctx.clock.now()))
  )
    throw new SecondFactorRequiredError();
}

/**
 * Admin procedures that remove access or data (suspend, delete, sign out, change roles,
 * delete or re-own a workspace) also need a sign-in from the last 15 minutes, else
 * FORBIDDEN with `appCode` REAUTH_REQUIRED. In the browser that is this session's sign-in;
 * over MCP (no browser session) the admin's newest own sign-in (owner decision).
 */
export const adminDestructiveProcedure = adminProcedure.use(
  async ({ ctx, next }) => {
    const signedInAt = ctx.session ? ctx.session.createdAt : ctx.lastSignInAt;
    if (!isRecentSignIn(signedInAt, ctx.clock.now())) {
      // Thrown as the domain error so the formatter adds its code (data.appCode).
      throw new ReauthRequiredError();
    }
    await requireAdminSecondFactor(ctx);
    return next();
  }
);

/**
 * The one admin procedure an impersonated session calls: stopping the impersonation. The
 * session must be an impersonation by an active admin, with the portal on; anything else
 * is NOT_FOUND, like every other `admin.*` procedure. Exported as a marker for the
 * architecture test.
 */
export const requireImpersonator = t.middleware(async ({ ctx, next }) => {
  const impersonatedBy = ctx.session?.impersonatedBy;
  if (ctx.config.ADMIN_PORTAL !== "on" || !ctx.user || !impersonatedBy) {
    throw notFound();
  }
  const access = await findAdminAccess(ctx, {
    userId: impersonatedBy,
    qaAdminEmail: ctx.qaAdminEmail,
    sessionCreatedAt: ctx.session?.createdAt ?? null,
  });
  if (!access.isAdmin) throw notFound();
  return next({ ctx: { ...ctx, user: ctx.user, impersonatedBy } });
});

/** See requireImpersonator. */
export const impersonatorProcedure = publicProcedure.use(requireImpersonator);
