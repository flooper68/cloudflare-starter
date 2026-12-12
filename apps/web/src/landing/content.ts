/**
 * The copy and links of the home page (src/pages/index.astro): the starter's own page.
 * What the starter does (pillars, groups, features) is data in src/content/features.ts;
 * this file holds the page's own words. A project replaces both with its product's
 * landing: docs/reference/docs-site.md#replace-the-landing-page.
 */
import { DOCS } from "@/docs/docs.config";

export const LINKS = {
  docs: "/docs/",
  start: "/docs/start/",
  changelog: "/docs/changelog/",
  roadmap: "/docs/roadmap/",
  feed: "/docs/changelog.xml",
  github: DOCS.repoUrl,
  issues: `${DOCS.repoUrl}/issues`,
  storybook: "/_storybook/",
  signIn: "/sign-in",
  /**
   * "Try the demo app": sign up on this deployment. A signed-in visitor who follows it is
   * sent on to the app by /sign-up itself, so the prerendered page needs no session.
   */
  demo: "/sign-up",
  /** Per-request pages show it instead of Sign in and Try the demo when signed in. */
  app: "/app/dashboard",
  costs: "https://developers.cloudflare.com/workers/platform/pricing/",
} as const;

/**
 * The hook. Measured on 8 Nov 2026 by hand from a fresh clone to the local sign-up page: about
 * 45 s with Bun's cache warm (clone 27 s, install 3 s, migrate 3 s, dev server and first
 * page 8 s) and about 80 s cold (install 41 s). A deploy needs a Cloudflare login,
 * resources and secrets and was not timed, so the headline says "today", not minutes.
 */
export const HERO = {
  eyebrow: {
    tag: "New",
    text: "API keys, webhooks and feedback",
  },
  title: "Ship an agent-native app today.",
  description:
    "Build on Cloudflare with sign-in, workspaces, billing and MCP built in. Give scripts scoped access, send signed webhooks and collect feedback from your users.",
  demoLine:
    "Demo accounts at starter.flooper.me expire after 7 days. Already have an account?",
  sceneLabel:
    "One app in the middle, with agents and people sending it requests, and the database, file storage, jobs, email and analytics beside it.",
} as const;

export const SECTIONS = {
  pillars: {
    kicker: "What you get",
    title: "Four things you don't have to build",
    lead: "Try a shared workspace, connect a script to Notes or invite an agent to work alongside your team.",
  },
  map: {
    kicker: "Feature map",
    title: "Explore the starter",
    lead: "Choose a group to see how it connects to the app, or switch to the full feature list.",
  },
  tour: {
    kicker: "Feature tour",
    title: "Watch the app in action",
    lead: "Follow an agent from sign-in to its first note, then invite a teammate and check the admin dashboard.",
    more: "More walkthroughs",
  },
  costs: {
    kicker: "What it costs",
    title: "What the base plan covers",
    lead: "The Workers Paid plan starts at $5 per month. Your bill depends on compute time, storage and other usage across the account.",
    note: "Selected Cloudflare rates checked 12 December 2026. Domain registration and additional usage cost extra.",
  },
  start: {
    kicker: "Start in minutes",
    title: "Start with one prompt",
    lead: "Replace <name> with your project name. Paste the prompt into your coding agent in an empty folder. It asks before making account changes.",
  },
  closing: {
    title: "Start from a working app",
    lead: "Explore the demo, then create your own repository from the template.",
  },
} as const;

/**
 * The receipt in "What it costs": what the $5 plan covers, the included allowance in short
 * form, and the price above it. Numbers as sourced from Cloudflare's pricing pages on
 * 12 December 2026. The cost guide links to the individual rate tables.
 */
export const RECEIPT: readonly {
  readonly item: string;
  readonly included: string;
  readonly above: string;
}[] = [
  {
    item: "App, API and agents",
    included: "10M requests",
    above: "then $0.30 / million requests",
  },
  {
    item: "Worker CPU",
    included: "30M CPU ms",
    above: "then $0.02 / million CPU ms",
  },
  {
    item: "Database",
    included: "5 GB · 25B row reads · 50M writes",
    above: "then $1 / million writes",
  },
  {
    item: "File storage",
    included: "10 GB · free egress",
    above: "then $0.015 / GB-month",
  },
  {
    item: "Queue operations",
    included: "1M queue ops",
    above: "then $0.40 / million",
  },
  { item: "Email", included: "3,000 emails", above: "then $0.35 / 1,000" },
  {
    item: "Analytics and metrics",
    included: "10M data points",
    above: "not billed yet",
  },
  {
    item: "Logs and traces",
    included: "50 GB in · 10 GB-month stored",
    above: "then $0.25 / GB in · $0.10 / GB-month stored",
  },
  {
    item: "Bot checks",
    included: "Unlimited challenges",
    above: "up to 20 widgets on Free",
  },
];

/**
 * The prompt the home page offers instead of manual setup steps: a coding agent reads
 * AGENTS.md and the start-project skill and does the rest, asking before it touches any
 * account. Its one source is start-prompt.ts (README and the docs quote the same text).
 */
export { START_PROMPT } from "./start-prompt";

export const PRODUCTION_CHECKS: readonly string[] = [
  "Tested at every layer, in CI",
  "Automated accessibility checks in Storybook",
  "Browser journeys check the content security policy",
  "Structured logs, metrics and sampled traces",
  "Audit history for key account and workspace changes",
  "Every table is in the privacy catalog",
  "Rate-limit policies checked in CI",
  "Separate liveness and readiness checks",
  "Scheduled dependency checks in the starter repository",
];

/** The only place the page names the technology. */
export const UNDER_THE_HOOD =
  "Astro and React on Cloudflare Workers, D1 with Drizzle, R2, Queues, Cron Triggers, Email Service, Analytics Engine, Turnstile, Rate Limiting, Better Auth and tRPC, on Bun.";

export const FOOTER: readonly {
  readonly title: string;
  readonly links: readonly { readonly label: string; readonly href: string }[];
}[] = [
  {
    title: "Product",
    links: [
      { label: "Try the demo", href: LINKS.demo },
      { label: "Sign in", href: LINKS.signIn },
      { label: "Changelog", href: LINKS.changelog },
      { label: "Roadmap", href: LINKS.roadmap },
      { label: "Feature map", href: "/#feature-map" },
    ],
  },
  {
    title: "Docs",
    links: [
      { label: "Overview", href: LINKS.docs },
      { label: "Start a project", href: LINKS.start },
      { label: "Add a feature", href: "/docs/guides/how-to-add-a-feature/" },
      { label: "Architecture", href: "/docs/architecture/overview/" },
    ],
  },
  {
    title: "Project",
    links: [
      { label: "GitHub", href: LINKS.github },
      { label: "Storybook", href: LINKS.storybook },
      { label: "Release feed", href: LINKS.feed },
      { label: "Report an issue", href: LINKS.issues },
    ],
  },
];
