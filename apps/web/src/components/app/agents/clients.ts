/** Setup guidance, not a claim that each client version has been tested. */
export const clients = [
  {
    name: "Claude",
    hint: "Web connector",
    steps: [
      "In Customize → Connectors, select Add → Custom → Web.",
      "Name the connector, paste the URL and continue. Choose Sign in now and Register automatically under OAuth client.",
      "Select Add and connect. A team admin may need to add the connector first.",
    ],
    guide:
      "https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities",
    open: "https://claude.ai/",
  },
  {
    name: "ChatGPT",
    hint: "Custom MCP plugin",
    steps: [
      "On the web, open Plugins and choose + → Add custom MCP server. Your workspace must allow custom plugins.",
      "Add a name and paste the server URL. Choose OAuth with dynamic client registration.",
      "Review the plugin details, create it and connect your account.",
    ],
    guide: "https://developers.openai.com/api/docs/guides/custom-mcp-server",
    open: "https://chatgpt.com/",
  },
  {
    name: "Cursor",
    hint: "Project configuration",
    steps: [
      "Open your project’s .cursor/mcp.json configuration.",
      "Merge the example below into the existing mcpServers object, using a unique server name.",
      "Save, then connect the server in your MCP settings.",
    ],
    guide: "https://cursor.com/docs/context/mcp",
  },
  {
    name: "Codex",
    hint: "Command line",
    steps: [
      "Open a terminal with the Codex CLI installed.",
      "Run the commands below, using a unique server name in both.",
      "Follow the sign-in prompt in your browser.",
    ],
    guide: "https://developers.openai.com/codex/mcp/",
  },
  {
    name: "VS Code",
    hint: "Copilot tools",
    steps: [
      "With Copilot selected, run Chat: Open Customizations from the Command Palette.",
      "In MCP Servers, select Add Server in the User group. Choose HTTP and paste the URL.",
      "Give it a name, start the server and follow the sign-in prompt.",
    ],
    guide: "https://code.visualstudio.com/docs/agent-customization/mcp-servers",
  },
  {
    name: "Other MCP client",
    hint: "Streamable HTTP",
    steps: [
      "Open the assistant’s tool settings and add a remote MCP server.",
      "Choose Streamable HTTP and paste the server URL.",
      "Connect using OAuth with dynamic client registration. Your client must support both.",
    ],
    guide: "https://modelcontextprotocol.io/clients",
  },
] as const;

export type Assistant = (typeof clients)[number];
export type Activity = {
  clientId: string;
  tool: string;
  title: string;
  at: number;
};
export type Capability = { name: string; title: string; kind: string };

export function connectionExample(name: Assistant["name"], endpoint: string) {
  if (name === "Cursor")
    return JSON.stringify(
      { mcpServers: { workspace: { url: endpoint } } },
      null,
      2
    );
  if (name === "Codex")
    return (
      "codex mcp add workspace --url '" +
      endpoint.replaceAll("'", "'\\''") +
      "'\ncodex mcp login workspace"
    );
  return null;
}

/** Add a feature's example prompts alongside its MCP tools. Only offer available tools. */
export const promptGroups = {
  notes: [
    ["list_notes", "List my most recent notes in this workspace."],
    ["search_notes", "Find my notes about launch plans."],
    ["create_note", "Create a note called “My first AI note”."],
  ],
  members: [
    ["list_members", "Who belongs to this workspace? Group members by role."],
    ["list_invitations", "Which workspace invitations are still open?"],
  ],
  billing: [
    ["get_billing_summary", "Which plan limits am I closest to reaching?"],
  ],
  account: [["whoami", "Which account am I using?"]],
} as const;

export type Feature = keyof typeof promptGroups;

export function promptsFor(
  capabilities: readonly Capability[],
  feature?: Feature
) {
  const available = new Set(capabilities.map((tool) => tool.name));
  const groups = feature
    ? [promptGroups[feature]]
    : Object.values(promptGroups);
  return groups
    .flatMap((group) => group.map(([tool, prompt]) => ({ tool, prompt })))
    .filter(({ tool }) => available.has(tool));
}

/** A different connected agent's background activity cannot complete this walkthrough. */
export function firstAction(
  activity: readonly Activity[],
  clientId: string,
  since: number
) {
  return activity
    .filter((item) => item.clientId === clientId && item.at > since)
    .sort((a, b) => a.at - b.at)[0];
}
