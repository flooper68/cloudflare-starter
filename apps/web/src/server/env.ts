import type { JobEnvelope } from "@cloudflare-starter/features";

/**
 * Worker bindings and variables, read with `import { env } from "cloudflare:workers"`.
 * Secrets come from `apps/web/.dev.vars` locally and `wrangler secret put` when deployed;
 * their shape is validated by `parseAppConfig` in `src/lib/config.ts`.
 */
export interface AppEnv {
  readonly DB: D1Database;
  readonly FILES: R2Bucket;
  /** Producer of the job queue; `buildPlatform` fails naming it when it is missing. */
  readonly APP_QUEUE?: Queue<JobEnvelope>;
  /** version_metadata binding: the deployed version id is the `release` in logs and reports. */
  readonly CF_VERSION_METADATA?: WorkerVersionMetadata;
  /** Workers Rate Limiting, used by the edge policies of RATE_LIMIT_POLICIES. */
  readonly RL_AUTH_IP?: RateLimit;
  readonly RL_MUTATION?: RateLimit;
  readonly RL_MCP_IP?: RateLimit;
  readonly RL_MCP_USER?: RateLimit;
  readonly RL_UPLOAD?: RateLimit;
  readonly RL_BILLING_WEBHOOK?: RateLimit;
  readonly RL_INVITE?: RateLimit;
  readonly RL_TOKEN_LOOKUP?: RateLimit;
  readonly RL_UNSUBSCRIBE?: RateLimit;
  readonly RL_ANALYTICS?: RateLimit;
  readonly RL_HEALTH?: RateLimit;
  readonly RL_CSP_REPORT?: RateLimit;
  readonly RL_QA_BYPASS?: RateLimit;
  /** Workers Analytics Engine dataset of product events (ANALYTICS=analytics-engine). */
  readonly ANALYTICS_EVENTS?: AnalyticsEngineDataset;
  readonly APP_ENV?: string;
  /** Required var, validated by `parsePlatformConfig`: workers-logs | none. */
  readonly LOG_SINK?: string;
  /** Required var, validated by `parsePlatformConfig`: workers-logs | none. */
  readonly ERROR_REPORTER?: string;
  /** Required var, validated by `parsePlatformConfig`: d1 | none. */
  readonly FEATURE_FLAGS?: string;
  /** Required var, validated by `parsePlatformConfig`: analytics-engine | none. */
  readonly METRICS?: string;
  /** Required var, validated by `parsePlatformConfig`: workers | none. */
  readonly TRACING?: string;
  /** Required var, validated by `parseAbuseConfig`: on | off (the QA suite's human-check bypass). */
  readonly QA_BYPASS?: string;
  /** With QA_BYPASS=on: the mail domain the bypass covers (`parseAbuseConfig`). */
  readonly QA_EMAIL_DOMAIN?: string;
  /** Secret, with QA_BYPASS=on: the token the QA suite sends in `x-qa-token`. */
  readonly QA_TOKEN?: string;
  /** Required var, validated by `parsePlatformConfig`: enforce | report-only. */
  readonly CSP_MODE?: string;
  /** Analytics Engine dataset binding; required when METRICS=analytics-engine. */
  readonly METRICS_DATASET?: AnalyticsEngineDataset;
  /** Required var, validated by `parseAnalyticsConfig`: analytics-engine | none. */
  readonly ANALYTICS?: string;
  /** Required var, validated by `parseAnalyticsConfig`: cloudflare | none. */
  readonly WEB_ANALYTICS?: string;
  readonly APP_URL?: string;
  readonly BETTER_AUTH_SECRET?: string;
  readonly OUTGOING_WEBHOOK_URLS?: string;
  readonly GOOGLE_CLIENT_ID?: string;
  readonly GOOGLE_CLIENT_SECRET?: string;
  /** Setup-written var, validated by `parseAppConfig`: off | manual | provider. */
  readonly BILLING?: string;
  // The container workflow demo (starter-only: container-workflow-demo).
  readonly RL_CONTAINER_RUN?: RateLimit;
  /**
   * The container workflow demo (docs/guides/how-to-run-container-workflows.md): the
   * Workflow that runs each container run, and the pi container Worker (apps/container)
   * as a service binding (CONTAINER_DEMO_RUNNER=container).
   */
  readonly CONTAINER_RUN_WORKFLOW?: Workflow<{ readonly runId: string }>;
  readonly PI_CONTAINER_SERVICE?: Fetcher;
  /** Required vars, validated by `parseAppConfig`: on | off, a positive integer, container | fake. */
  readonly CONTAINER_DEMO?: string;
  readonly CONTAINER_DEMO_DAILY_CAP?: string;
  readonly CONTAINER_DEMO_RUNNER?: string;
  readonly [key: string]: unknown;
}
