import {
  authenticateApiKey,
  noopProductAnalytics,
  type RateLimitedError,
  type RequestContext,
  randomIds,
  systemClock,
} from "@cloudflare-starter/features";
import { buildRequiredConfig } from "@/lib/env";
import { getDb } from "@/server/db";
import type { AppEnv } from "@/server/env";
import { buildPlatform } from "@/server/platform";
import { refuseOverLimit } from "@/server/rate-limited-response";
import { createAppContext } from "@/server/trpc/context";

/** Shared by the tRPC and MCP adapters after checking the per-IP budget. */
export async function apiKeyContext(
  token: string,
  env: AppEnv,
  requestContext: RequestContext,
  refuse: (error: RateLimitedError) => Response
) {
  const identity = await authenticateApiKey(
    { db: getDb(env), clock: systemClock, ids: randomIds, requestContext },
    token,
    buildRequiredConfig(env).security
  );
  if (!identity) return null;
  const limited = await refuseOverLimit(
    buildPlatform(env),
    "mcp.user",
    { userId: identity.user.id, ip: requestContext.ip },
    refuse
  );
  if (limited) return limited;
  return {
    ...createAppContext(identity.user, requestContext, env),
    // Background requests from an integration are not visits by the owner.
    analytics: noopProductAnalytics,
    apiKey: identity.grant,
  };
}
