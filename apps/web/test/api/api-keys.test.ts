import type { APIContext } from "astro";
import { expect, it } from "vitest";
import { POST } from "@/pages/api/trpc/[...trpc]";
import { getAuth } from "@/server/auth";
import { handleMcp } from "@/server/mcp/handler";
import {
  APP_URL,
  browserCallerFor,
  callerFor,
  env,
  expectCrossWorkspaceDenied,
  mcpAccessToken,
  signUp,
  testRequestContext,
} from "./helpers";

const input = { name: "Notes sync", scope: "notes.read", days: 7 } as const;

async function rpc(
  token: string,
  path: string,
  params: Record<string, unknown> = {},
  mutation = false
) {
  const url = new URL(`/api/trpc/${path}`, APP_URL);
  if (!mutation) url.searchParams.set("input", JSON.stringify(params));
  const request = new Request(url, {
    method: mutation ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: mutation ? JSON.stringify(params) : undefined,
  });
  return POST({
    request,
    url,
    locals: { requestContext: testRequestContext() },
  } as unknown as APIContext);
}

async function mcp(
  token: string,
  method = "tools/list",
  params: Record<string, unknown> = {}
) {
  const request = new Request(`${APP_URL}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ jsonrpc: "2.0", method, id: 1, params }),
  });
  return handleMcp(request, env, testRequestContext());
}

it("limits bearer access to one workspace and its explicit Notes scope on both transports", async () => {
  const owner = await signUp("Key owner", "owner@key.test");
  const { caller, resHeaders } = browserCallerFor(owner);
  const workspaceId = (await caller.workspace.create({ name: "North" })).id;
  await caller.notes.create({ workspaceId, title: "North only" });
  const other = (await caller.workspace.create({ name: "South" })).id;
  await caller.notes.create({ workspaceId: other, title: "South only" });
  const { token, id } = await caller.apiKeys.create({ workspaceId, ...input });
  expect(resHeaders.get("Cache-Control")).toContain("no-store");
  expect((await caller.apiKeys.list({ workspaceId })).items).toMatchObject([
    { id, scope: "notes.read" },
  ]);
  const response = await rpc(token, "notes.list");
  expect(response.status).toBe(200);
  expect(response.headers.get("ratelimit-policy")).toContain("mcp.user");
  const listing = await response.text();
  expect(listing).toContain("North only");
  expect(listing).not.toContain("South only");
  expect((await rpc(token, "notes.list", { workspaceId: other })).status).toBe(
    404
  );
  expect((await rpc(token, "apiKeys.list")).status).toBe(403);
  expect(
    (await rpc(token, "notes.create", { title: "Draft" }, true)).status
  ).toBe(403);
  const tools = await (await mcp(token)).text();
  expect(tools).toContain("list_notes");
  expect(tools).not.toContain("create_note");
  expect(tools).not.toContain("list_api_keys");
  const called = await mcp(token, "tools/call", {
    name: "list_notes",
    arguments: {},
  });
  expect(await called.text()).toContain("North only");
  const write = await caller.apiKeys.create({
    ...input,
    scope: "notes.write",
    workspaceId,
  });
  expect(
    (await rpc(write.token, "notes.create", { title: "From the API" }, true))
      .status
  ).toBe(200);
  expect((await rpc(write.token, "notes.delete", {}, true)).status).toBe(403);
  await caller.apiKeys.revoke({ workspaceId, id });
  expect((await rpc(token, "notes.list")).status).toBe(401);
  expect((await mcp(token)).status).toBe(401);
});
it("requires a fresh non-impersonated browser to issue keys", async () => {
  const owner = await signUp("User", "fresh@key.test");
  await expect(callerFor(owner).apiKeys.create(input)).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  await expect(
    browserCallerFor(owner, { signedInMinutesAgo: 16 }).caller.apiKeys.create(
      input
    )
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(
    browserCallerFor(owner, { impersonatedBy: "admin" }).caller.apiKeys.create(
      input
    )
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});
it("checks each management procedure across workspaces", async () => {
  await expectCrossWorkspaceDenied("apiKeys.list", {});
  await expectCrossWorkspaceDenied("apiKeys.create", input);
  await expectCrossWorkspaceDenied("apiKeys.revoke", {
    id: "00000000-0000-4000-8000-000000000001",
  });
});

it("lets OAuth owners review and revoke keys without disclosing the value or granting issuance", async () => {
  const owner = await signUp("Agent owner", "oauth@key.test");
  const browser = browserCallerFor(owner).caller;
  const key = await browser.apiKeys.create(input);
  const session = await getAuth(env).api.getSession({
    headers: new Headers({ cookie: owner.cookie }),
  });
  const agent = await mcpAccessToken(owner, {
    clientId: "key-manager",
    sessionId: session?.session.id,
  });
  const tools = await (await mcp(agent)).text();
  expect(tools).toContain("list_api_keys");
  expect(tools).not.toContain("create_api_key");
  const listed = await (
    await mcp(agent, "tools/call", { name: "list_api_keys", arguments: {} })
  ).text();
  expect(listed).toContain(key.id);
  expect(listed).not.toContain(key.token);
  const revoked = await mcp(agent, "tools/call", {
    name: "revoke_api_key",
    arguments: { id: key.id },
  });
  expect(await revoked.text()).toContain(key.id);
  expect((await browser.apiKeys.list({})).items).toHaveLength(0);
});

it("requires sign-in for every management call", async () => {
  const guest = callerFor(null).apiKeys;
  await expect(guest.list({})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  await expect(guest.create(input)).rejects.toMatchObject({
    code: "UNAUTHORIZED",
  });
  await expect(
    guest.revoke({ id: "00000000-0000-4000-8000-000000000001" })
  ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
});
