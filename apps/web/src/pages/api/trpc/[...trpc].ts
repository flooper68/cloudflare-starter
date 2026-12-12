import { env as workerEnv } from "cloudflare:workers";
import { mutationPolicy, RateLimitedError } from "@cloudflare-starter/features";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import type { APIRoute } from "astro";
import { apiKeyContext } from "@/server/api-key-context";
import type { AppEnv } from "@/server/env";
import { buildPlatform } from "@/server/platform";
import {
  rateLimitedHeaders,
  rateLimitPolicyHeader,
} from "@/server/rate-limit-headers";
import {
  rateLimitedResponse,
  refuseOverLimit,
} from "@/server/rate-limited-response";
import { createAppContext, sessionOf, userOf } from "@/server/trpc/context";
import { appRouter } from "@/server/trpc/router";

async function handler(context: Parameters<APIRoute>[0]) {
  const authorization = context.request.headers.get("authorization");
  let keyContext: ReturnType<typeof createAppContext> | undefined;
  // Never blend a bearer identity with cookie auth or fall back on invalid credentials.
  if (authorization !== null) {
    const env = workerEnv as AppEnv;
    const requestContext = context.locals.requestContext;
    const refuse = (error: RateLimitedError) =>
      rateLimitedResponse(error, requestContext, "/api/trpc");
    const limited = await refuseOverLimit(
      buildPlatform(env),
      "mcp.ip",
      { ip: requestContext.ip, userId: null },
      refuse
    );
    if (limited) return limited;
    const token = /^Bearer\s+(\S+)$/i.exec(authorization)?.[1];
    const result =
      token && (await apiKeyContext(token, env, requestContext, refuse));
    if (!result)
      return new Response("Unauthorized", {
        status: 401,
        headers: { "WWW-Authenticate": "Bearer" },
      });
    if (result instanceof Response) return result;
    keyContext = result;
  }
  if (
    !keyContext &&
    context.request.method === "POST" &&
    context.request.headers.get("x-trpc-source") !== "app"
  ) {
    return new Response("Forbidden", { status: 403 });
  }

  return fetchRequestHandler({
    allowBatching: !keyContext,
    endpoint: "/api/trpc",
    req: context.request,
    router: appRouter,
    // The cookie session and the headers go along for the admin portal: recent sign-in
    // checks and impersonation, which swaps the session cookie (resHeaders).
    createContext: ({ resHeaders }) =>
      keyContext ??
      createAppContext(
        userOf(context.locals.user),
        context.locals.requestContext,
        undefined,
        {
          browser: {
            session: sessionOf(context.locals.session),
            exchange: { headers: context.request.headers, resHeaders },
          },
        }
      ),
    // Mutations name their quota (RateLimit-Policy); a refused one answers 429 with
    // Retry-After and RateLimit (draft-ietf-httpapi-ratelimit-headers).
    responseMeta({ errors, info }) {
      const limited = errors
        .map((error) => error.cause)
        .find((cause) => cause instanceof RateLimitedError);
      if (limited) {
        return {
          headers: rateLimitedHeaders(
            limited.policy,
            limited.retryAfterSeconds
          ),
        };
      }
      const policies = (info?.type === "mutation" ? info.calls : [])
        .map((call) => call.path)
        .map(mutationPolicy)
        .filter((id) => id !== null);
      if (keyContext) policies.push("mcp.ip", "mcp.user");
      return policies.length
        ? { headers: { "RateLimit-Policy": rateLimitPolicyHeader(policies) } }
        : {};
    },
  });
}

export const GET: APIRoute = handler;
export const POST: APIRoute = handler;
