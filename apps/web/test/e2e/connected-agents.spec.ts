import { createHash, randomBytes } from "node:crypto";

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "./fixtures";
import { open, sharedSession } from "./helpers";

// Settings › Connected agents as the shared user: connect a test MCP client through the
// real OAuth flow and consent page, see it listed, disconnect it, and check its token is
// refused. No sign-up here.
test.use({
  storageState: sharedSession,
  video: process.env.AGENTS_EVIDENCE_DIR ? "on" : "retain-on-failure",
});

async function capture(page: Page, state: string) {
  const dir = process.env.AGENTS_EVIDENCE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  for (const theme of ["dark", "light"] as const) {
    await page.evaluate((value) => {
      document.documentElement.dataset.theme = value;
    }, theme);
    await page.screenshot({
      path: join(dir, `${state}-${theme}.png`),
      animations: "disabled",
    });
  }
}

test("the dashboard opens an in-app guide with local preview and contextual prompts", async ({
  page,
}) => {
  await open(page, "/app/dashboard");
  const connect = page
    .getByRole("link", { name: "Connect AI agent", exact: true })
    .first();
  await expect(connect).toBeVisible();
  await capture(page, "dashboard");
  await connect.click();
  await expect(
    page.getByRole("heading", { name: "Choose your AI assistant" })
  ).toBeVisible();
  await capture(page, "chooser");
  await page.getByRole("button", { name: "List my notes locally" }).click();
  await expect(page.getByRole("link", { name: "Open Notes" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /^Claude/ }).click();
  await expect(
    page.getByRole("button", { name: "Copy MCP URL" })
  ).toBeVisible();
  await expect(page.getByText("Waiting for authorization…")).toBeVisible();
  await capture(page, "mobile-instructions");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("heading", { name: "What agents can do" })
  ).toBeVisible();
  await capture(page, "empty");
  await open(page, "/app/notes");
  await page.getByRole("button", { name: "Try with AI" }).click();
  const dialog = page.getByRole("dialog", { name: "Try with AI" });
  await expect(
    dialog.getByText("List my most recent notes in this workspace.")
  ).toBeVisible();
  await capture(page, "prompts");
  await dialog.getByRole("link", { name: "Connect AI agent" }).click();
  await expect(
    page.getByRole("heading", { name: "Choose your AI assistant" })
  ).toBeVisible();
});

const CALLBACK = "https://client.example.test/e2e-callback";

test("connect an MCP client, see it in Settings › Connected agents, disconnect it, and its token stops working", async ({
  page,
  baseURL,
}) => {
  const clientName = `E2E agent ${Date.now()}`;
  const guide = await page.context().newPage();
  await open(guide, "/app/agents?connect=true");
  await guide.getByRole("button", { name: /Other MCP client/ }).click();
  await expect(guide.getByText("Waiting for authorization…")).toBeVisible();
  const mcp = `${baseURL}/mcp`;

  // The client registers itself (RFC 7591), as Claude does.
  // Better Auth checks the Origin of every POST that carries the session cookie.
  const origin = { origin: baseURL as string };
  const registered = await page.request.post("/api/auth/oauth2/register", {
    headers: origin,
    data: {
      client_name: clientName,
      redirect_uris: [CALLBACK],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      scope: "openid profile email offline_access",
      resources: [mcp],
    },
  });
  expect(registered.status()).toBe(201);
  const { client_id: clientId } = (await registered.json()) as {
    client_id: string;
  };

  // The person allows it on the consent page; the client's callback receives the code.
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  let code: string | null = null;
  await page.route(`${CALLBACK}*`, (route) => {
    code = new URL(route.request().url()).searchParams.get("code");
    return route.fulfill({ contentType: "text/plain", body: "connected" });
  });
  const authorize = new URLSearchParams({
    client_id: clientId,
    redirect_uri: CALLBACK,
    response_type: "code",
    code_challenge: challenge,
    code_challenge_method: "S256",
    scope: "openid profile email offline_access",
    resource: mcp,
    state: "e2e-state",
    prompt: "consent",
  });
  await open(page, `/api/auth/oauth2/authorize?${authorize}`);
  await expect(page).toHaveURL(/\/consent\?/);
  await expect(page.getByText(clientName)).toBeVisible();
  await expect(page.getByText(/Settings › Connected agents/)).toBeVisible();
  await page.getByRole("button", { name: "Allow" }).click();
  await expect.poll(() => code).not.toBeNull();

  const token = await page.request.post("/api/auth/oauth2/token", {
    headers: origin,
    form: {
      grant_type: "authorization_code",
      client_id: clientId,
      code: code ?? "",
      code_verifier: verifier,
      redirect_uri: CALLBACK,
      resource: mcp,
    },
  });
  expect(token.status()).toBe(200);
  const { access_token: accessToken } = (await token.json()) as {
    access_token: string;
  };
  const callMcp = () =>
    page.request.post("/mcp", {
      headers: {
        authorization: `Bearer ${accessToken}`,
        accept: "application/json, text/event-stream",
      },
      data: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "whoami", arguments: {} },
      },
    });
  expect((await callMcp()).status()).toBe(200);

  await guide.bringToFront();
  await expect(
    guide.getByRole("heading", { name: `${clientName} is authorized` })
  ).toBeVisible();
  await expect(guide.getByText("Who am I succeeded")).toBeVisible();
  await capture(guide, "success");
  await guide.getByRole("button", { name: "View activity" }).click();
  await expect(
    guide.getByRole("list", { name: "Recent agent actions" })
  ).toContainText("Who am I");
  await capture(guide, "activity");
  await guide.close();

  // Listed, with the consent page's words and this browser as the approver.
  await open(page, "/app/settings/connected-agents");
  await expect(
    page.getByRole("heading", { name: "Connected agents", level: 2 })
  ).toBeVisible();
  const row = page.getByRole("listitem").filter({ hasText: clientName });
  await expect(row).toContainText("client.example.test");
  await expect(row).toContainText("Approved in this browser");
  await expect(
    row.getByRole("list", { name: `What ${clientName} may do` })
  ).toContainText("Stay connected until you revoke it");

  // Disconnect asks first, then removes it.
  await row.getByRole("button", { name: `Disconnect ${clientName}` }).click();
  const dialog = page.getByRole("alertdialog", {
    name: `Disconnect ${clientName}?`,
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText("Agent disconnected")).toBeVisible();
  await expect(page.getByText(clientName)).toHaveCount(0);

  // Its still-unexpired access token is refused from now on.
  const refused = await callMcp();
  expect(refused.status()).toBe(401);
  expect(refused.headers()["www-authenticate"]).toContain(
    'error="invalid_token"'
  );
});
