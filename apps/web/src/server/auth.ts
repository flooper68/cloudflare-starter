import { mcp } from "@better-auth/mcp";
import {
  betterAuthRules,
  buildErasureHandlers,
  checkSignUpAllowed,
  completeUserErasure,
  DomainError,
  getSecurityState,
  LastAdminError,
  LastOwnerError,
  LimitReachedError,
  prepareUserErasure,
  promoteBootstrapAdmin,
  provisionUser,
  qaAdminEmail,
  RATE_LIMIT_POLICIES,
  randomIds,
  recordAccountDeletion,
  SignUpNotAllowedError,
  scheduleDemoSeed,
  schema,
  systemClock,
  verifyHuman,
} from "@cloudflare-starter/features";
import { type BetterAuthOptions, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { admin, jwt } from "better-auth/plugins";

import { SIGN_UP_SEATS_FULL_MESSAGE } from "@/lib/auth-links";
import type { AppConfig } from "@/lib/config";
import { buildEmailFeature, buildRequiredConfig } from "@/lib/env";
import { createAdminAuthGateway } from "@/server/admin-auth-gateway";
import { productAnalyticsFor } from "@/server/analytics-audience";
import {
  auditAuthEndpoint,
  auditDatabaseHooks,
  auditHumanCheckFailed,
  auditImpersonationConsentRefused,
  auditPasswordReset,
  authOperationId,
  contextFor,
  runAuthOperation,
} from "@/server/auth-audit";
import {
  deliverAuthLinkWithoutEmail,
  EMAIL_LINK_PATHS,
  emailNotConfiguredError,
  mayLogAuthLinks,
} from "@/server/auth-mail";
import {
  assuranceFields,
  authAssurance,
  enforceAuthSecurity,
  securityPlugins,
} from "@/server/auth-security";
import { billingGateFor } from "@/server/billing-provider";
import { getDb } from "@/server/db";
import { demoRuntimeFor } from "@/server/demo";
import type { AppEnv } from "@/server/env";
import { buildPlatform } from "@/server/platform";
import {
  type QaAdminAuth,
  refuseQaAddressWithoutToken,
  refuseQaUserWithoutToken,
  refuseSocialQaAccount,
  shortenQaAdminSession,
  syncQaAdminRole,
} from "@/server/qa-admin";
import { qaBypassesHumanCheck } from "@/server/qa-bypass";

export const AUTH_BASE_PATH = "/api/auth";
export const MCP_PATH = "/mcp";
export const SIGN_IN_PAGE = "/sign-in";
export const CONSENT_PAGE = "/consent";
export const APP_NAME = "Cloudflare Starter";

/** The header the browser sends the Turnstile token in (Better Auth's captcha convention). */
export const HUMAN_CHECK_HEADER = "x-captcha-response";

/**
 * Better Auth endpoints that need a human check, and the action the widget renders with
 * (the forms pass the same action, and Siteverify echoes it back).
 */
export const HUMAN_CHECKED_PATHS: Readonly<
  Record<string, "sign-up" | "sign-in" | "password-reset">
> = {
  "/sign-up/email": "sign-up",
  "/sign-in/email": "sign-in",
  "/request-password-reset": "password-reset",
};

/** OAuth endpoints that grant an (MCP) client access as the signed-in user. */
const OAUTH_GRANT_PATHS: readonly string[] = [
  "/oauth2/authorize",
  "/oauth2/consent",
];

/** The code a refused OAuth grant from an impersonation session answers with. */
export const IMPERSONATION_OAUTH_REFUSED = "IMPERSONATION_OAUTH_REFUSED";

/**
 * An admin impersonating a user must not authorize an OAuth client as them: its tokens
 * would outlast the one-hour impersonation and act as the user with no admin in sight.
 * Refuses authorize and consent from an impersonation session (403, recorded); the consent
 * page shows the same refusal.
 */
async function refuseOAuthWhileImpersonating(
  env: AppEnv,
  ctx: Parameters<typeof getSessionFromCtx>[0] & {
    readonly path: string;
    readonly query?: unknown;
    readonly body?: unknown;
  }
): Promise<void> {
  if (!OAUTH_GRANT_PATHS.includes(ctx.path)) return;
  const session = await getSessionFromCtx(ctx);
  const impersonatedBy = (
    session?.session as { impersonatedBy?: string | null } | undefined
  )?.impersonatedBy;
  if (!session || !impersonatedBy) return;
  const clientId =
    (ctx.query as { client_id?: unknown } | undefined)?.client_id ??
    (ctx.body as { client_id?: unknown } | undefined)?.client_id;
  await auditImpersonationConsentRefused(env, ctx, {
    userId: session.user.id,
    impersonatedBy,
    clientId: typeof clientId === "string" ? clientId : null,
  });
  throw new APIError("FORBIDDEN", {
    code: IMPERSONATION_OAUTH_REFUSED,
    message:
      "You are impersonating this user: connecting an app as them is not allowed. Stop impersonating first.",
  });
}

/**
 * Human-checked endpoints our own server code calls in-process through `auth.api`, where
 * there is no visitor to check: an admin sending a reset link (server/admin-auth-gateway.ts,
 * already authorized by adminProcedure). Sign-up and sign-in are never exempt.
 */
const IN_PROCESS_EXEMPT_PATHS: readonly string[] = ["/request-password-reset"];

/**
 * Whether the endpoint runs for an in-process `auth.api` call rather than an HTTP request.
 * Better Auth puts the incoming Request on the context of every call through its router
 * (`auth.handler`, which serves /api/auth/*); only `auth.api.*` from server code has none.
 * Nothing a client sends (headers, query, path spelling) can remove it.
 */
function isInProcessCall(ctx: {
  readonly path: string;
  readonly request?: Request;
}): boolean {
  return (
    ctx.request === undefined && IN_PROCESS_EXEMPT_PATHS.includes(ctx.path)
  );
}

/**
 * The human check for `hooks.before` (TURNSTILE=on): refuses the human-checked endpoints
 * unless the verifier accepts the token, and records the refusal in the audit log. Fails
 * closed: an unavailable provider refuses the request too. With QA_BYPASS=on the QA suite's
 * requests skip it (server/qa-bypass.ts).
 */
async function enforceHumanCheck(
  env: AppEnv,
  ctx: {
    readonly path: string;
    readonly headers?: Headers;
    readonly body?: unknown;
    readonly request?: Request;
  }
): Promise<void> {
  const form = HUMAN_CHECKED_PATHS[ctx.path];
  if (!form) return;
  if (isInProcessCall(ctx)) return;
  // The automated QA suite (QA_BYPASS=on, a QA address and the QA token) skips Turnstile
  // only; everything after this hook still runs.
  if (await qaBypassesHumanCheck(env, ctx, form)) return;
  const headers = ctx.headers ?? new Headers();
  const platform = buildPlatform(env);
  const requestContext = contextFor(env, ctx);
  try {
    await verifyHuman(
      {
        humanVerifier: platform.humanVerifier,
        onFailure: async ({ reason, detail }) => {
          // The provider failing is ours to fix, not the visitor's: report it.
          if (reason === "unavailable") {
            platform.errors.capture(
              new Error(detail ?? "Human verification unavailable"),
              requestContext,
              { "app.auth.human_check.form": form }
            );
          }
          await auditHumanCheckFailed(env, ctx, form, reason);
        },
      },
      {
        token: headers.get(HUMAN_CHECK_HEADER),
        remoteIp: requestContext.ip,
        action: form,
      }
    );
  } catch (error) {
    if (error instanceof DomainError && error.code) {
      throw new APIError(
        error.kind === "unavailable" ? "SERVICE_UNAVAILABLE" : "BAD_REQUEST",
        { code: error.code, message: error.message }
      );
    }
    throw error;
  }
}

/**
 * Refuses a sign-up the environment's policy does not allow (SIGN_UP, SIGN_UP_DOMAINS,
 * BOOTSTRAP_ADMIN_EMAIL, pending invitations). Runs in `user.create.before`, so it covers
 * every method, Google included; a refused Google sign-up redirects to
 * `/sign-in?error=SIGN_UP_INVITE_ONLY`. In single mode a sign-up that would join the app's
 * workspace past its `seats` limit is refused with `LIMIT_REACHED` (billing). A named
 * function so other checks on the same hook (abuse protection) compose with it.
 */
export async function enforceSignUpPolicy(
  env: AppEnv,
  user: { readonly email: string }
): Promise<void> {
  try {
    await checkSignUpAllowed(
      {
        db: getDb(env),
        clock: systemClock,
        billing: billingGateFor(env, contextFor(env, null)),
      },
      { email: user.email, settings: buildRequiredConfig(env).workspaces }
    );
  } catch (error) {
    if (error instanceof SignUpNotAllowedError) {
      throw new APIError("FORBIDDEN", {
        code: SignUpNotAllowedError.CODE,
        message: error.message,
      });
    }
    if (error instanceof LimitReachedError) {
      throw new APIError("FORBIDDEN", {
        code: LimitReachedError.CODE,
        message: SIGN_UP_SEATS_FULL_MESSAGE,
      });
    }
    throw error;
  }
}

/**
 * Gives a new user their workspace (provisionUser), right after Better Auth creates them.
 * Fails open like the audit hooks: the account already exists, so a failure (the audit
 * insert included) is reported with the request's trace id and the sign-up succeeds; the
 * app then shows "You are not in a workspace" until it is fixed.
 */
async function provisionNewUser(
  env: AppEnv,
  user: { readonly id: string; readonly email: string },
  ctx: { readonly request?: Request } | null
): Promise<void> {
  const requestContext = { ...contextFor(env, ctx), userId: user.id };
  let workspaceId: string | null = null;
  try {
    ({ workspaceId } = await provisionUser(
      {
        db: getDb(env),
        clock: systemClock,
        ids: randomIds,
        requestContext,
        analytics: productAnalyticsFor(env, { email: user.email }),
        billing: billingGateFor(env, requestContext),
      },
      {
        user,
        settings: buildRequiredConfig(env).workspaces,
        sharedWorkspaceName: APP_NAME,
      }
    ));
  } catch (error) {
    buildPlatform(env).errors.capture(error, requestContext, {
      "app.auth.hook": "user.create.after",
    });
    return;
  }
  // Demo mode (DEMO_MODE=on, DEMO_SAMPLE_DATA=on): sample notes for the new workspace,
  // written by a queued job. Fails open like provisioning: sign-up never fails for it.
  try {
    const platform = buildPlatform(env);
    await scheduleDemoSeed(
      {
        jobQueue: platform.jobQueue,
        clock: systemClock,
        ids: randomIds,
        demo: demoRuntimeFor(env),
      },
      {
        userId: user.id,
        ownerEmail: user.email,
        workspaceId,
        context: requestContext,
      }
    );
  } catch (error) {
    buildPlatform(env).errors.capture(error, requestContext, {
      "app.auth.hook": "user.create.after",
      "app.demo.operation": "schedule_seed",
    });
  }
}

/**
 * Makes the BOOTSTRAP_ADMIN_EMAIL account a platform admin once its address is verified
 * (promoteBootstrapAdmin). Runs after a user is created (Google verifies the address) and
 * after one is updated (email verification). Fails open like the other hooks: the
 * failure is reported and `bun run setup:admin` promotes by hand.
 */
async function promoteBootstrapIfVerified(
  env: AppEnv,
  user: {
    readonly id: string;
    readonly email: string;
    readonly emailVerified: boolean;
    readonly role?: string | null;
  },
  ctx: { readonly request?: Request } | null,
  hook: string
): Promise<void> {
  const { bootstrapAdminEmail } = buildRequiredConfig(env).workspaces;
  // The QA suite's admin too, while QA_BYPASS=on (server/qa-admin.ts).
  const qaBypass = buildPlatform(env).qaBypass;
  const qaAdmin = qaBypass ? qaAdminEmail(qaBypass.emailDomain) : null;
  if ((!bootstrapAdminEmail && !qaAdmin) || !user.emailVerified) return;
  const requestContext = contextFor(env, ctx);
  try {
    await promoteBootstrapAdmin(
      {
        db: getDb(env),
        clock: systemClock,
        ids: randomIds,
        requestContext,
        gateway: createAdminAuthGateway(() => getAuth(env), null),
      },
      { user, bootstrapAdminEmail, qaAdminEmail: qaAdmin }
    );
  } catch (error) {
    buildPlatform(env).errors.capture(error, requestContext, {
      "app.auth.hook": hook,
    });
  }
}

/**
 * Before a user is deleted: their own workspaces go with their files (R2 objects
 * included), they leave shared ones; refused while they are a workspace's last owner.
 * Runs from `user.deleteUser.beforeDelete` (the deletion endpoint, before anything is
 * deleted) and from `user.delete.before` (every deletion; Better Auth's internal
 * `deleteUser` has removed sessions and accounts by then, so a refusal there signs the
 * user out). Running twice is harmless: the second run finds nothing left to do.
 */
async function prepareAccountDeletion(
  env: AppEnv,
  userId: string,
  ctx: { readonly request?: Request } | null
) {
  const db = getDb(env);
  try {
    await prepareUserErasure(
      {
        db,
        clock: systemClock,
        ids: randomIds,
        requestContext: contextFor(env, ctx),
        ...buildErasureHandlers({ db, bucket: env.FILES, clock: systemClock }),
      },
      { userId, operationId: authOperationId() }
    );
  } catch (error) {
    if (error instanceof LastOwnerError || error instanceof LastAdminError) {
      throw new APIError("BAD_REQUEST", {
        code: error instanceof LastAdminError ? "LAST_ADMIN" : "LAST_OWNER",
        message: error.message,
      });
    }
    throw error;
  }
}

export interface AuthMethods {
  readonly passkeys?: boolean;
  readonly emailPassword: boolean;
  readonly google: boolean;
  readonly requireEmailVerification: boolean;
}

/** Which sign-in methods this deployment offers (env flags; Google needs both keys). */
export function getAuthMethods(env: AppEnv): AuthMethods {
  const config = buildRequiredConfig(env);
  return { ...authMethodsOf(config), passkeys: config.security.passkeys };
}

/** The sign-in methods a parsed config turns on. */
export function authMethodsOf(
  config: Pick<
    AppConfig,
    | "AUTH_EMAIL_PASSWORD"
    | "AUTH_REQUIRE_EMAIL_VERIFICATION"
    | "GOOGLE_CLIENT_ID"
    | "GOOGLE_CLIENT_SECRET"
  >
): AuthMethods {
  return {
    emailPassword: config.AUTH_EMAIL_PASSWORD,
    google: Boolean(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET),
    requireEmailVerification:
      config.AUTH_EMAIL_PASSWORD && config.AUTH_REQUIRE_EMAIL_VERIFICATION,
  };
}

/**
 * Better Auth's admin plugin, used for its data model and enforcement only: the `role`,
 * `banned`, `banReason`, `banExpires` columns on `user`, `impersonatedBy` on `session`, the
 * refusal of banned users at sign-in, and impersonation sessions. Its HTTP endpoints are
 * closed (`ADMIN_HTTP_PATHS` in `disabledPaths`): the admin portal acts through our own
 * `admin.*` procedures and use cases (server/admin-auth-gateway.ts).
 */
export const adminPlugin = admin({
  defaultRole: "user",
  adminRoles: ["admin"],
  impersonationSessionDuration: 60 * 60,
  allowImpersonatingAdmins: false,
  bannedUserMessage:
    "This account is suspended. Contact the app's administrators if you think this is a mistake.",
});

/** Every HTTP path of the admin plugin (`/admin/set-role`, …), closed with `disabledPaths`. */
export const ADMIN_HTTP_PATHS: readonly string[] = Object.values(
  adminPlugin.endpoints
).map((endpoint) => endpoint.path);

/** The canonical MCP resource; access tokens are audience-bound to it. */
export function mcpResource(appUrl: string): string {
  return `${appUrl.replace(/\/+$/, "")}${MCP_PATH}`;
}

export function createAuthOptions(env: AppEnv) {
  const config = buildRequiredConfig(env);
  const methods = authMethodsOf(config);
  const email = buildEmailFeature(env);

  if (!methods.emailPassword && !methods.google) {
    throw new Error(
      "No sign-in method is enabled: set AUTH_EMAIL_PASSWORD=true or both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET"
    );
  }
  const { workspaces } = config;
  if (
    workspaces.mode === "single" &&
    workspaces.signUpDomains.length > 0 &&
    methods.emailPassword &&
    !methods.requireEmailVerification
  ) {
    // Anyone could claim an address on the domain and join the app's workspace.
    throw new Error(
      "SIGN_UP_DOMAINS in single mode trusts the email domain: set AUTH_REQUIRE_EMAIL_VERIFICATION=true (or turn off AUTH_EMAIL_PASSWORD and use Google)"
    );
  }
  if (
    workspaces.bootstrapAdminEmail &&
    methods.emailPassword &&
    !methods.requireEmailVerification
  ) {
    // Whoever signs up first with that address would get its rights.
    throw new Error(
      "BOOTSTRAP_ADMIN_EMAIL needs AUTH_REQUIRE_EMAIL_VERIFICATION=true (or AUTH_EMAIL_PASSWORD=false and Google sign-in)"
    );
  }
  if (methods.requireEmailVerification && !email.enabled) {
    throw new Error(
      "AUTH_REQUIRE_EMAIL_VERIFICATION needs email: the EMAIL binding and EMAIL_FROM"
    );
  }

  // Auth links carry tokens: they may be logged only when APP_ENV is explicitly "local"
  // (an unset APP_ENV does not count). See server/auth-mail.ts.
  const linkEnvironment = env.APP_ENV ?? "";
  const refuseEmailLinks = !email.enabled && !mayLogAuthLinks(linkEnvironment);

  /** Mail when configured; otherwise the link goes to the local dev log, or the request fails. */
  async function sendAuthMail(input: {
    readonly to: { readonly email: string; readonly name: string };
    readonly subject: string;
    readonly action: string;
    readonly url: string;
  }) {
    if (!email.enabled || !email.value) {
      deliverAuthLinkWithoutEmail(
        { logger: buildPlatform(env).logger, environment: linkEnvironment },
        { subject: input.subject, to: input.to.email, url: input.url }
      );
      return;
    }

    await email.value.send({
      to: input.to,
      subject: input.subject,
      text: `Open this link to ${input.action}: ${input.url}`,
      html: `<p>Open <a href="${input.url}">this link</a> to ${input.action}.</p>`,
    });
  }

  const audit = auditDatabaseHooks(env);
  const security = securityPlugins(env, config.security);

  return {
    appName: APP_NAME,
    baseURL: config.APP_URL,
    basePath: AUTH_BASE_PATH,
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [config.APP_URL],
    // D1 has no interactive transactions.
    database: drizzleAdapter(getDb(env), {
      provider: "sqlite",
      schema,
      transaction: false,
    }),
    emailAndPassword: {
      enabled: methods.emailPassword,
      requireEmailVerification: methods.requireEmailVerification,
      revokeSessionsOnPasswordReset: true,
      // Audit log: a completed reset (server/auth-audit.ts).
      onPasswordReset: ({ user }, request) =>
        auditPasswordReset(env, user.id, request),
      async sendResetPassword({ user, url }) {
        await sendAuthMail({
          to: user,
          subject: "Reset your password",
          action: "choose a new password",
          url,
        });
      },
    },
    emailVerification: {
      // Sent on sign-up whenever email can go out; required only with the flag.
      sendOnSignUp: methods.emailPassword && email.enabled,
      autoSignInAfterVerification: true,
      async sendVerificationEmail({ user, url }) {
        await sendAuthMail({
          to: user,
          subject: "Verify your email",
          action: "verify your email address",
          url,
        });
      },
    },
    socialProviders:
      methods.google && config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: config.GOOGLE_CLIENT_ID,
              clientSecret: config.GOOGLE_CLIENT_SECRET,
              prompt: "select_account" as const,
            },
          }
        : {},
    account: {
      accountLinking: {
        enabled: true,
        allowDifferentEmails: false,
        allowUnlinkingAll: false,
      },
    },
    user: {
      changeEmail: {
        enabled: true,
        updateEmailWithoutVerification: false,
        async sendChangeEmailConfirmation({ user, url }) {
          await sendAuthMail({
            to: user,
            subject: "Confirm email change",
            action: "confirm your email change",
            url,
          });
        },
      },
      deleteUser: {
        // Password or a fresh session is required by Better Auth. The UI also asks for
        // an explicit confirmation; last-owner checks run before sessions are removed.
        enabled: true,
        beforeDelete: async (user, request) => {
          await prepareAccountDeletion(env, user.id, { request });
        },
        afterDelete: async (user, request) => {
          await recordAccountDeletion(
            {
              db: getDb(env),
              clock: systemClock,
              ids: randomIds,
              requestContext: { ...contextFor(env, { request }), ip: null },
            },
            { userId: user.id }
          );
        },
      },
    },
    databaseHooks: {
      // The QA admin's short sessions and role (server/qa-admin.ts).
      session: {
        ...audit.session,
        create: {
          before: (session) =>
            shortenQaAdminSession(env, qaAdminAuth(env), session),
          after: async (session, ctx) => {
            await audit.session?.create?.after?.(session, ctx);
            await syncQaAdminRole(env, qaAdminAuth(env), session.userId, ctx);
          },
        },
      },
      // No social account on a QA address's user (server/qa-admin.ts).
      account: {
        create: {
          before: async (account) => {
            await refuseSocialQaAccount(env, qaAdminAuth(env), account);
          },
        },
      },
      user: {
        create: {
          before: async (user, ctx) => {
            // QA addresses only with the QA token, by every method (server/qa-admin.ts).
            refuseQaUserWithoutToken(env, user, ctx);
            await enforceSignUpPolicy(env, user);
          },
          after: async (user, ctx) => {
            await provisionNewUser(env, user, ctx);
            // Audit log: sign-ups (server/auth-audit.ts).
            await audit.user?.create?.after?.(user, ctx);
            await promoteBootstrapIfVerified(
              env,
              user,
              ctx,
              "user.create.after"
            );
          },
        },
        update: {
          after: async (user, ctx) => {
            // Only the verification itself promotes: any other update (an admin's
            // demotion, a ban, a profile change) must not turn the role back to admin.
            if (ctx?.path !== "/verify-email") return;
            await promoteBootstrapIfVerified(
              env,
              user,
              ctx,
              "user.update.after"
            );
          },
        },
        delete: {
          before: async (user, ctx) => {
            await prepareAccountDeletion(env, user.id, ctx);
          },
          after: async (user, ctx) => {
            const platform = buildPlatform(env);
            await completeUserErasure(
              {
                db: getDb(env),
                clock: systemClock,
                ids: randomIds,
                requestContext: contextFor(env, ctx),
                email: platform.email,
                errors: platform.errors,
                jobQueue: platform.jobQueue,
              },
              {
                userId: user.id,
                email: user.email,
                operationId: authOperationId(),
              }
            );
          },
        },
      },
    },
    session: {
      freshAge: 15 * 60,
      // Short cookie cache keeps get-session cheap without long-lived stale data.
      cookieCache: { enabled: true, maxAge: 60 },
      additionalFields: assuranceFields,
    },
    advanced: {
      // Behind Cloudflare the client IP is CF-Connecting-IP.
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    // Counters in D1, so the limit holds across isolates. The per-path rules are the
    // catalog's better-auth policies (RATE_LIMIT_POLICIES in packages/features/src/abuse).
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: betterAuthRules(RATE_LIMIT_POLICIES),
    },
    plugins: [
      jwt(),
      // OAuth 2.1 authorization server for MCP clients such as Claude: they register
      // themselves (RFC 7591), the user signs in on SIGN_IN_PAGE and approves on
      // CONSENT_PAGE, and the token works only for MCP_PATH.
      mcp({
        resource: mcpResource(config.APP_URL),
        loginPage: SIGN_IN_PAGE,
        consentPage: CONSENT_PAGE,
        scopes: ["openid", "profile", "email", "offline_access"],
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        extensions: [
          {
            claims: {
              accessToken: async ({ user, sessionId }) => {
                if (!user) return {};
                if (!sessionId)
                  throw new APIError("BAD_REQUEST", {
                    error: "invalid_grant",
                    error_description:
                      "The authorization session ended. Reconnect this client.",
                  });
                const state = await getSecurityState(
                  { db: getDb(env), clock: systemClock },
                  { userId: user.id, sessionId, settings: config.security }
                );
                if (!state.sessionValid || state.decision !== "allowed")
                  throw new APIError("BAD_REQUEST", {
                    error: "invalid_grant",
                    error_description:
                      "The authorization session ended or requires verification. Reconnect this client.",
                  });
                return { starter_session_id: sessionId };
              },
            },
          },
        ],
      }),
      adminPlugin,
      security.factors,
      security.keys,
      authAssurance(env),
    ],
    telemetry: { enabled: false },
    // The admin plugin's endpoints answer 404 over HTTP; server code still calls them
    // through auth.api (impersonation) and auth.$context (server/admin-auth-gateway.ts).
    disabledPaths: [...ADMIN_HTTP_PATHS],
    // Audit log: sign-in and sign-up (server/auth-audit.ts).
    hooks: {
      // Audit log: failed sign-in and password reset requests (server/auth-audit.ts).
      after: createAuthMiddleware((ctx) => auditAuthEndpoint(env, ctx)),
      before: createAuthMiddleware(async (ctx) => {
        // Turnstile on sign-up, sign-in and password reset (TURNSTILE=on), first: a bot
        // learns nothing else about the request.
        await enforceHumanCheck(env, ctx);
        // QA addresses only with the QA token (QA_BYPASS=on): nobody else claims them.
        refuseQaAddressWithoutToken(env, ctx);
        // No OAuth (MCP) grants from an admin's impersonation session.
        await refuseOAuthWhileImpersonating(env, ctx);
        const signedOut = await enforceAuthSecurity(env, ctx);
        if (signedOut) return signedOut;
        // Deployed without email, refuse link-sending endpoints up front, for every address:
        // failing only inside sendResetPassword would answer differently for registered
        // emails (account enumeration).
        if (refuseEmailLinks && EMAIL_LINK_PATHS.includes(ctx.path)) {
          throw emailNotConfiguredError();
        }
      }),
    },
  } satisfies BetterAuthOptions;
}

/** Better Auth's user lookup and the admin gateway, for the QA admin hooks. */
function qaAdminAuth(env: AppEnv): QaAdminAuth {
  return {
    findUser: async (userId) => {
      const found = await (
        await getAuth(env).$context
      ).internalAdapter.findUserById(userId);
      return found
        ? {
            id: found.id,
            email: found.email,
            emailVerified: found.emailVerified,
            role: (found as { role?: string | null }).role ?? null,
          }
        : null;
    },
    gateway: createAdminAuthGateway(() => getAuth(env), null),
  };
}

function createAuth(env: AppEnv) {
  const auth = betterAuth(createAuthOptions(env));
  return {
    ...auth,
    handler: (request: Request) =>
      runAuthOperation(env, { request }, undefined, () =>
        auth.handler(request)
      ),
    withErasureOperation: (operationId: string, handle: () => Promise<void>) =>
      runAuthOperation(env, null, operationId, handle),
  };
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthSession = Auth["$Infer"]["Session"];

/**
 * How long a cached Better Auth instance may stay unbuilt before the next request builds a
 * fresh one. Building it (`auth.$context`) queries D1 (the OAuth provider plugin's init),
 * and that query belongs to the request that started it: if that request ends early (the
 * browser navigated away), the query is cancelled and `$context` never settles, so every
 * request awaiting it would hang for the isolate's lifetime. Better Auth 1.7.14 has no
 * option to build the context eagerly or per request.
 */
export const AUTH_CONTEXT_STALL_MS = 10_000;

/**
 * How long a request waits for an instance another request is still building before it
 * builds its own (`readyAuth`). Far above a normal build (one D1 query), so a slow build is
 * only built twice, never awaited forever.
 */
export const AUTH_CONTEXT_WAIT_MS = 3_000;

interface AuthEntry {
  readonly env: AppEnv;
  readonly auth: Auth;
  readonly createdAt: number;
  settled: boolean;
}

/** Per-isolate cache, like the database client: the newest instance, and the newest built one. */
let cache: AuthEntry | undefined;
let built: AuthEntry | undefined;

function newEntry(env: AppEnv, now: number): AuthEntry {
  const entry: AuthEntry = {
    env,
    auth: createAuth(env),
    createdAt: now,
    settled: false,
  };
  entry.auth.$context.then(
    () => {
      entry.settled = true;
      built = entry;
    },
    () => undefined
  );
  cache = entry;
  return entry;
}

/**
 * The isolate's Better Auth instance. A built one wins over a newer one that is still
 * building, so code that runs after `readyAuth` in a request never waits on another
 * request's build; an unbuilt one older than AUTH_CONTEXT_STALL_MS is replaced.
 */
export function getAuth(env: AppEnv): Auth {
  const now = Date.now();
  if (cache?.env === env && cache.settled) return cache.auth;
  if (built?.env === env) return built.auth;
  const stalled =
    cache !== undefined &&
    !cache.settled &&
    now - cache.createdAt > AUTH_CONTEXT_STALL_MS;
  if (!cache || cache.env !== env || stalled) newEntry(env, now);
  return (cache as AuthEntry).auth;
}

/**
 * The instance once its context is built, for the start of a request (the middleware, the
 * auth handler, discovery, /mcp). When another request is still building the shared one,
 * it waits at most `waitMs`, then builds its own: that build's D1 query belongs to this
 * request, so it cannot be cancelled by another request ending. Without this, a request
 * that arrived while a cancelled build was pending hung until the client gave up.
 */
export async function readyAuth(
  env: AppEnv,
  waitMs: number = AUTH_CONTEXT_WAIT_MS
): Promise<Auth> {
  const auth = getAuth(env);
  const entry = cache?.auth === auth ? cache : built;
  if (!entry || entry.settled) return auth;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ready = await Promise.race([
    auth.$context.then(
      () => true,
      () => true
    ),
    new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), waitMs);
    }),
  ]);
  clearTimeout(timer);
  if (ready) return auth;
  const own = newEntry(env, Date.now());
  await own.auth.$context;
  return own.auth;
}
