/** Shared itinerary for the human setup command and JSON readers. No saved "done" flags. */
export type State = "done" | "pending" | "unchecked" | "failed";
export interface SetupStep {
  id: string;
  title: string;
  next: string;
  online?: boolean;
  requires?: string;
  check(): State | Promise<State>;
  run?(): boolean | Promise<boolean>;
}

export type Mode = "plan" | "status" | "apply";
export type Progress = Pick<SetupStep, "id" | "title" | "next"> & {
  state: State;
};

/** A failed/declined step stops all writes. Resume probes every prerequisite again. */
export async function inspectSetup(
  steps: SetupStep[],
  mode: Mode,
  progress?: (step: Progress) => void
) {
  const results: Progress[] = [];
  let stopped = false;
  for (const step of steps) {
    const { id, title, next } = step;
    let state: State = "unchecked";
    const blocked =
      step.requires &&
      !results.some((s) => s.id === step.requires && s.state === "done");
    if (!stopped && !blocked && !(step.online && mode === "plan")) {
      try {
        state = await step.check();
        if (mode === "apply" && state === "pending" && step.run) {
          if (await step.run()) state = await step.check();
        }
      } catch {
        // Keep unknown provider output and configuration values out of the report.
        state = "failed";
      }
    }
    const result = { id, title, next, state };
    progress?.(result);
    results.push(result);
    if (mode === "apply" && state !== "done") stopped = true;
  }
  const first = results.find((item) => item.state !== "done");
  return { ready: !first, next: first?.next ?? null, steps: results };
}

/** Only show an origin, never user info, paths or query parameters from local settings. */
export function localOrigin(raw?: string) {
  if (!raw || !URL.canParse(raw)) return undefined;
  const url = new URL(raw);
  return url.origin === raw && ["http:", "https:"].includes(url.protocol)
    ? url.origin
    : undefined;
}

export function productionOrigin(route: string | undefined, script: string) {
  if (!route || /(?:\/|\.)example\.(com|org|net)$/i.test(route))
    return undefined;
  const site = script.match(/(?:^|\s)SITE_URL=(\S+)/)?.[1];
  return site === route ? route : undefined;
}

export function selectedAccount(
  accounts: { name: string; id: string }[],
  selected?: string
) {
  return selected
    ? accounts.find((account) => account.id === selected)
    : accounts.length === 1
      ? accounts[0]
      : undefined;
}

export function requiredSecrets(vars: Record<string, string>) {
  return [
    "APP_URL",
    "BETTER_AUTH_SECRET",
    ...(vars.TURNSTILE === "on" ? ["TURNSTILE_SECRET_KEY"] : []),
    ...(vars.ANALYTICS === "analytics-engine" ? ["ANALYTICS_ID_SECRET"] : []),
    ...(vars.QA_BYPASS === "on" ? ["QA_TOKEN"] : []),
    ...(vars.AUTH_EMAIL_PASSWORD === "false"
      ? ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]
      : []),
  ];
}

/** A response from a different Worker (or an old route) cannot complete setup. */
export async function checkDeployment(
  origin: string,
  version: string,
  request: (url: string) => Promise<Response>
) {
  try {
    const ready = await request(`${origin}/health/ready`);
    if (!ready.ok) return false;
    const status = (await ready.json()) as {
      status?: string;
      releaseId?: string;
    };
    if (status.status !== "pass" || status.releaseId !== version) return false;
    for (const path of ["/", "/sign-in", "/sign-up"]) {
      const page = await request(origin + path);
      if (
        !page.ok ||
        !page.headers.get("content-type")?.includes("text/html") ||
        !/<h1[\s>]/i.test(await page.text())
      )
        return false;
    }
    const discovery = await request(
      `${origin}/.well-known/oauth-protected-resource/mcp`
    );
    if (!discovery.ok) return false;
    const resource = (await discovery.json()) as {
      resource?: string;
      authorization_servers?: string[];
    };
    return (
      resource.resource === `${origin}/mcp` &&
      Boolean(resource.authorization_servers?.length)
    );
  } catch {
    return false;
  }
}
