# Use workspace API keys

::reviewed{date="2026-12-12"}

A workspace owner can give a server-side integration access to Notes through tRPC or MCP. Each key works in one workspace as its creator, even if they switch to another workspace or sign out.

::video{id="api-keys" poster="api-keys" title="Issue and revoke a workspace key"}

## Create and use a key

1. Sign in and select the workspace. Open **Settings → API keys** or choose **API keys** under **Connections** on the dashboard. Creation requires a sign-in within the last 15 minutes. If you have two-factor authentication, verify a fresh factor at sign-in. Impersonation cannot manage keys.
2. Enter a recognizable name. Choose **Read notes** for list, search and get. **Read and write notes** also permits create, update and comment. Neither scope grants deletion, other features, key management or admin access.
3. Choose an expiry of up to 90 days. Select **Create key**, copy it into your server's secret manager, then select **Done**. You cannot recover the value later. Keep it out of browser bundles, logs and URLs.
4. Send it as a bearer token over HTTPS. In this example the secret manager supplies the environment variable and the app origin comes from your configuration.

```js
const response = await fetch(
  new URL("/api/trpc/notes.list?input=%7B%7D", process.env.APP_URL),
  {
    headers: { Authorization: `Bearer ${process.env.NOTES_API_KEY}` },
  }
);
if (!response.ok) throw new Error(`Notes request failed (${response.status})`);
const { items } = (await response.json()).result.data;
```

For MCP, use the same header on the app's `/mcp` endpoint. Only permitted Notes tools appear. Omit `workspaceId` for both transports. A different workspace returns 404. Use one tRPC call per request. A key never falls back to the browser session.

## Rotate or revoke

A workspace can have 20 unexpired keys. Create a replacement, save its short public ID alongside the secret and update your integration. Verify that it works, then **Revoke** the old key by checking its ID in the confirmation. New requests using it will receive 401. An owner connected via [OAuth](how-to-setup-mcp.md) can list metadata and revoke through `list_api_keys` and `revoke_api_key`. Issuance is browser-only.

D1 stores a SHA-256 digest. The audit log records creation, successful authentication and revocation by key ID. Workspace and account exports include metadata only. Losing owner access, suspension or a change in factor enrollment blocks use. Removing the membership, deleting the user or deleting the workspace removes the keys. Expired rows are removed when the next key is created.

Bearer requests share the [MCP rate limits](how-to-configure-abuse-protection.md) by IP and creator. Mutations also use the existing user budget. Respect the retry delay on 429.

## Deploy

Fresh projects get `workspace_api_keys` in the initial migration. For an existing installation, [apply all pending D1 migrations and check the schema](how-to-setup-d1.md#upgrading-from-the-november-demo) before deploying the Worker. Creating only the key table and indexes leaves the upgrade incomplete. No new bindings are needed.
