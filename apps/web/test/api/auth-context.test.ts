import { describe, expect, it } from "vitest";

import { createAuthCache, getAuth, readyAuth } from "@/server/auth";

import { env } from "./helpers";

// Simulate requests whose D1 initialization is stalled or rejected after navigation.
const never = () => new Promise<never>(() => {});

/** D1 whose queries never answer while `hanging()` is true, as for a cancelled request. */
function switchableD1(real: D1Database, hanging: () => boolean): D1Database {
  return new Proxy(real, {
    get(target, property) {
      if (property === "prepare") {
        return (query: string) => {
          if (!hanging()) return target.prepare(query);
          const statement: Record<string, unknown> = {
            all: never,
            raw: never,
            first: never,
            run: never,
          };
          statement.bind = () => statement;
          return statement as unknown as D1PreparedStatement;
        };
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

function settlesWithin(promise: Promise<unknown>, ms: number) {
  return Promise.race([
    promise.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms)),
  ]);
}

describe("Better Auth initialization across Worker requests", () => {
  it("building the context waits on D1", async () => {
    const stalledEnv = { ...env, DB: switchableD1(env.DB, () => true) };
    expect(await settlesWithin(getAuth(stalledEnv).$context, 1_000)).toBe(
      false
    );
  });

  it("never shares a pending context, even within the former stall window", async () => {
    let hanging = true;
    const isolated = { ...env, DB: switchableD1(env.DB, () => hanging) };
    const stuck = getAuth(isolated);
    expect(await settlesWithin(stuck.$context, 200)).toBe(false);
    hanging = false;
    const next = getAuth(isolated);
    expect(next).not.toBe(stuck);
    expect(await settlesWithin(next.$context, 5_000)).toBe(true);
    expect(getAuth(isolated)).toBe(next);
  });

  it("a second request finishes while the previous request is stuck", async () => {
    let hanging = true;
    const isolated = { ...env, DB: switchableD1(env.DB, () => hanging) };
    const stuck = getAuth(isolated);
    expect(await settlesWithin(stuck.$context, 200)).toBe(false);
    hanging = false;
    const ready = readyAuth(isolated);
    expect(await settlesWithin(ready, 5_000)).toBe(true);
    const auth = await ready;
    expect(auth).not.toBe(stuck);
    expect(await auth.api.getSession({ headers: new Headers() })).toBeNull();
    expect(getAuth(isolated)).toBe(auth);
    expect(await readyAuth(isolated)).toBe(auth);
  });

  it("leaves a rejected context with its caller, then caches the first success", async () => {
    // A real plugin may recover from a database error. Simulate the runtime
    // rejecting the whole context rather than a single plugin query.
    let failing = true;
    const lookup = createAuthCache(() => ({
      $context: failing
        ? Promise.reject(new Error("request ended"))
        : Promise.resolve({}),
    }));
    const first = lookup(env);
    await expect(first.$context).rejects.toThrow("request ended");
    failing = false;
    const next = lookup(env);
    expect(next).not.toBe(first);
    await next.$context;
    expect(lookup(env)).toBe(next);
  });

  it("does not replace a successful build when a slower request finishes", async () => {
    let finish!: () => void;
    const slow = new Promise<void>((resolve) => {
      finish = resolve;
    });
    let cold = true;
    const lookup = createAuthCache(() => ({
      $context: cold ? slow : Promise.resolve(),
    }));
    const earlier = lookup(env);
    cold = false;
    const later = lookup(env);
    await later.$context;
    finish();
    await earlier.$context;
    expect(lookup(env)).toBe(later);
  });

  it("reuses completed contexts only within the same environment", async () => {
    const isolated = { ...env };
    const first = await readyAuth(isolated);
    expect(await readyAuth(isolated)).toBe(first);
    expect(getAuth(isolated)).toBe(first);
    expect(await readyAuth({ ...isolated })).not.toBe(first);
  });
});
