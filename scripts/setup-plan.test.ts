import { describe, expect, it, vi } from "vitest";
import {
  checkDeployment,
  inspectSetup,
  localOrigin,
  productionOrigin,
  requiredSecrets,
  type SetupStep,
  selectedAccount,
} from "./setup-plan";

function fixture() {
  let complete = false;
  const step = {
    id: "resource",
    title: "Resource",
    next: "install",
    check: vi.fn(() => (complete ? ("done" as const) : ("pending" as const))),
    run: vi.fn(() => {
      complete = true;
      return true;
    }),
  };
  return step;
}

describe("setup itinerary", () => {
  it("reports an origin without embedded private data", () => {
    expect(localOrigin("http://localhost:4723")).toBe("http://localhost:4723");
    expect(localOrigin("http://name@localhost:4723")).toBeUndefined();
    expect(localOrigin("http://localhost:4723/?sample=one")).toBeUndefined();
    expect(localOrigin("about:blank")).toBeUndefined();
    expect(localOrigin("not configured")).toBeUndefined();
  });

  it("plans without remote reads or mutations, status rechecks without writing", async () => {
    const local = fixture();
    const remote = { ...fixture(), id: "remote", online: true };
    const plan = await inspectSetup([local, remote], "plan");
    expect(plan.steps.map((item) => item.state)).toEqual([
      "pending",
      "unchecked",
    ]);
    expect(remote.check).not.toHaveBeenCalled();
    await inspectSetup([local, remote], "status");
    expect(remote.check).toHaveBeenCalledOnce();
    expect(remote.run).not.toHaveBeenCalled();
    expect(local.run).not.toHaveBeenCalled();
  });
  it("resumes a paused setup without recreating completed resources", async () => {
    const first = fixture();
    const second = { ...fixture(), id: "email", next: "configure sender" };
    second.run.mockReturnValueOnce(false);
    const last = { ...fixture(), id: "deploy" };
    const steps = [first, second, last];
    const paused = await inspectSetup(steps, "apply");
    expect(paused.next).toBe("configure sender");
    expect(last.check).not.toHaveBeenCalled();
    expect(last.run).not.toHaveBeenCalled();
    const resumed = await inspectSetup(steps, "apply");
    expect(resumed.ready).toBe(true);
    expect(resumed.next).toBeNull();
    expect(first.run).toHaveBeenCalledOnce();
    expect(second.run).toHaveBeenCalledTimes(2);
    expect(last.run).toHaveBeenCalledOnce();
    expect((await inspectSetup(steps, "status")).ready).toBe(true);
  });
  it("does not mistake command success for a verified state", async () => {
    const step = fixture();
    step.run.mockReturnValue(true);
    const after = { ...fixture(), id: "next" };
    expect((await inspectSetup([step, after], "apply")).ready).toBe(false);
    expect(step.check).toHaveBeenCalledTimes(2);
    expect(after.run).not.toHaveBeenCalled();
  });
  it("fails closed and never serializes provider output or probes dependent resources", async () => {
    const first: SetupStep = {
      ...fixture(),
      check() {
        throw new Error("sensitive provider output");
      },
    };
    const next = { ...fixture(), id: "next", requires: first.id };
    const report = await inspectSetup([first, next], "status");
    expect(report.steps.map((x) => x.state)).toEqual(["failed", "unchecked"]);
    expect(next.check).not.toHaveBeenCalled();
    expect(JSON.stringify(report)).not.toContain("sensitive");
  });
  it("requires a real production domain matching SITE_URL", () => {
    const route = "https://app.example.dev";
    expect(productionOrigin(route, `SITE_URL=${route} bun run build`)).toBe(
      route
    );
    expect(
      productionOrigin(route, "SITE_URL=https://wrong.dev bun run build")
    ).toBeUndefined();
    expect(
      productionOrigin(
        "https://app.example.com",
        "SITE_URL=https://app.example.com bun run build"
      )
    ).toBeUndefined();
    expect(productionOrigin(undefined, "")).toBeUndefined();
  });
  it("checks only required secret names for the selected mode", () => {
    const names = requiredSecrets({
      AUTH_EMAIL_PASSWORD: "false",
      ANALYTICS: "analytics-engine",
      TURNSTILE: "on",
    });
    expect(names).toEqual([
      "APP_URL",
      "BETTER_AUTH_SECRET",
      "TURNSTILE_SECRET_KEY",
      "ANALYTICS_ID_SECRET",
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
    ]);
    expect(requiredSecrets({ AUTH_EMAIL_PASSWORD: "true" })).toEqual([
      "APP_URL",
      "BETTER_AUTH_SECRET",
    ]);
  });
  it("selects only a unique or explicitly chosen account", () => {
    const one = { id: "one", name: "Team one" };
    const two = { id: "two", name: "Team two" };
    expect(selectedAccount([one])).toBe(one);
    expect(selectedAccount([one, two])).toBeUndefined();
    expect(selectedAccount([one, two], "two")).toBe(two);
    expect(selectedAccount([one], "two")).toBeUndefined();
  });
});
describe("first deployment", () => {
  const origin = "https://app.example.dev";
  function request(url: string) {
    if (url.endsWith("/health/ready"))
      return Response.json({ status: "pass", releaseId: "active" });
    if (url.endsWith("/mcp"))
      return Response.json({
        resource: `${origin}/mcp`,
        authorization_servers: [`${origin}/api/auth`],
      });
    return new Response("<h1>Page</h1>", {
      headers: { "Content-Type": "text/html" },
    });
  }
  it("checks the active deployment, routes and MCP discovery", async () => {
    const get = vi.fn(async (url: string) => request(url));
    expect(await checkDeployment(origin, "active", get)).toBe(true);
    expect(get.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
      "/health/ready",
      "/",
      "/sign-in",
      "/sign-up",
      "/.well-known/oauth-protected-resource/mcp",
    ]);
  });
  it("rejects a stale route or a failed discovery document", async () => {
    expect(
      await checkDeployment(origin, "stale", async (url) => request(url))
    ).toBe(false);
    expect(
      await checkDeployment(origin, "active", async (url) =>
        url.endsWith("mcp") ? Response.json({ resource: origin }) : request(url)
      )
    ).toBe(false);
    expect(
      await checkDeployment(origin, "active", async (url) =>
        url.endsWith("sign-in")
          ? new Response(null, { status: 500 })
          : request(url)
      )
    ).toBe(false);
    expect(
      await checkDeployment(origin, "active", async () => {
        throw new Error("offline");
      })
    ).toBe(false);
  });
});
