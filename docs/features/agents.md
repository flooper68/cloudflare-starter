# Let agents use your app

::reviewed{date="2026-12-13"}

An MCP client such as Claude asks for permission to use your app. After approval, it calls tools with that person’s permissions. Choose **Connect AI agent** on the dashboard or open **AI Agents** in the sidebar. You can also search for **Connect AI agent** or **Copy MCP URL** with ⌘K (Ctrl+K on Windows and Linux).

For a script that only needs Notes, a workspace owner can issue an [expiring API key](../guides/how-to-use-api-keys.md). The key limits the script to one workspace. Use the consent flow below for interactive access to other tools.

::video{id="agents" poster="connected-agents" title="Agents & MCP in 75 seconds"}

## Connect an assistant

1. Open **AI Agents → Connect AI agent**. Choose an assistant and copy your app’s MCP URL.
2. Follow the in-app instructions. Your client must support Streamable HTTP and OAuth with dynamic client registration. Availability depends on your client version, plan and workspace policy.
3. Sign in with the account you want the assistant to use. Check the client name and return address. Only approve a client you recognize.
4. Return to the guide. It checks for a new approval while visible. For a previously approved client, select its name. Paste a suggested prompt into the assistant and check the successful tool call in **Recent activity**. Use **Check now** to resume after ten minutes.

The guide includes links to the setup instructions for [Claude](https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities), [ChatGPT](https://developers.openai.com/api/docs/guides/custom-mcp-server), [Cursor](https://cursor.com/docs/context/mcp), [Codex](https://developers.openai.com/codex/mcp/) and [VS Code](https://code.visualstudio.com/docs/agent-customization/mcp-servers). Choose **Other MCP client** for a compatible assistant.

On Notes, Members or Billing, select **Try with AI** to copy a relevant prompt. Nothing is sent until you paste it into your assistant. **What agents can do** shows examples for your permissions in the active workspace. Agents can act in your other workspaces according to your role in each.

## Where to find it

Open **AI Agents** from the sidebar, or choose **Connected agents** in the profile menu. **Recent activity** shows your latest 50 recorded successful calls across workspaces. It displays the tool name and time without request or result contents. Last use is shown when a matching call is in that history. **Settings → Connected agents** still lists approvals and supports disconnection.

:::screenshot{shot="connected-agents" alt="Settings › Connected agents, listing the demo MCP client"}
- What the agent may do, in the words of the consent page
- **Disconnect** ends access from the agent's next call

:::

## How it works

::flow[Agent asks -> You allow -> Token for your account -> Tool calls -> Disconnect]{title="Agent access: the agent asks, you allow, it calls tools as you until you disconnect it"}

- The agent registers itself and opens your app's sign-in. You sign in and see what it asks for, in words.
- It gets a token for `/mcp`, tied to you and to the browser that allowed it. Every call reloads both, so your workspaces and permissions apply as in the browser.
- Every tRPC procedure has a tool or a [documented exception](../reference/agent-tools.md#procedures-without-a-tool). For example, an owner creates API keys and rotates webhook signing keys in the browser.

## Turn it on

Every deployment includes the MCP endpoint. Hosted clients require a public HTTPS URL. When running locally, open **AI Agents → Connect AI agent → List my notes locally** to preview a read-only call to the Notes tool. The preview does not authorize an external client.

:::prompt{title="Paste this into your coding agent"}
```text
Connect Claude to my deployed app: tell me the connector URL to add in Claude
(<APP_URL>/mcp for the environment I name), then walk me through signing in and
allowing it, and check that the whoami tool answers.
```
:::

:::steps
1. **Add a custom connector in Claude** with the URL `https://<your-app>/mcp`.
2. **Sign in and allow it.** The consent page names the agent, your address and what it may do.
   ::shot{id="consent" alt="The consent page an agent shows before it gets access"}
3. **Ask it something.** "List my notes" calls `list_notes` in your current workspace.

:::

## Use it

:::tabs
```text title="In the app"
AI Agents › Connect AI agent
  Choose an assistant and try a prompt.
  See each agent, what it may do and when it connected.
  Disconnect: confirm, and its next call is refused.
```
```ts title="API"
// The same procedures the tools call, from the app's typed client.
const { items } = await trpc.account.agents.list.query();
const { activity, capabilities, endpoint } =
  await trpc.account.agents.experience.query();
// Call only after the user selects a connection and confirms removal.
async function disconnectSelected(clientId: string) {
  const agent = items.find((item) => item.clientId === clientId);
  if (!agent) return;
  await trpc.account.agents.disconnect.mutate({ clientId: agent.clientId });
}
```
```json title="MCP"
{ "method": "tools/call", "params": { "name": "list_connected_agents", "arguments": {} } }
{ "method": "tools/call", "params": { "name": "disconnect_agent", "arguments": { "clientId": "…" } } }
```
:::

:::decision{title="Why access ends at once"}
Each OAuth call to `/mcp` checks that the original consent and granting session are still valid. Disconnecting deletes the consent, so even an unexpired token is refused from its next call.
:::

:::gotcha{title="Agents can't reach localhost"}
Claude connects from Anthropic's servers. Try the full flow on your develop environment; locally, `bun run test` covers the tools.
:::

:::gotcha{title="An agent can disconnect itself"}
The call that does it completes; the next one is refused. It only ever removes access.
:::

## Limits

- Agents get your permissions, never more: an owner's agent can manage members, a member's cannot.
- Account erasure, second-factor reset and impersonation stay in the browser; they have no tools.
- Admin tools need a sign-in from the last 15 minutes for destructive actions ([Admin](admin.md)).
- Content your users wrote comes back marked as data, not instructions, so an agent does not obey a note.

## Add suggested prompts

Register your feature’s tool names with their workspace actions in `apps/web/src/server/mcp/guide.ts` and add tool and prompt pairs to `promptGroups` in `apps/web/src/components/app/agents/clients.ts`. Render `<TryWithAI feature="notes" />` with the new group key on the feature page. The app checks the available tool names before showing prompts.

## Related

- [Add an agent tool](../reference/mcp.md#adding-a-tool) and the parity rule
- [Accounts and security](accounts.md): tokens tied to the browser that allowed them
- [Notes](notes.md): the tools of the example feature
