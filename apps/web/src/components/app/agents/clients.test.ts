import { describe, expect, it } from "vitest";
import { clients, connectionExample, firstAction, promptsFor } from "./clients";

describe("the AI Agents walkthrough", () => {
  it("explains all six client options and uses the deployment URL for local configuration", () => {
    expect(clients.map((client) => client.name)).toEqual([
      "Claude",
      "ChatGPT",
      "Cursor",
      "Codex",
      "VS Code",
      "Other MCP client",
    ]);
    const endpoint = "https://example.test/mcp";
    expect(JSON.parse(connectionExample("Cursor", endpoint) ?? "")).toEqual({
      mcpServers: { workspace: { url: endpoint } },
    });
    expect(connectionExample("Codex", endpoint)).toContain(endpoint);
    expect(connectionExample("Claude", endpoint)).toBeNull();
  });
  it("only suggests features and operations available in the active workspace", () => {
    const available = [
      { name: "list_notes", title: "List notes", kind: "read" },
    ];
    expect(promptsFor(available, "billing")).toEqual([]);
    expect(promptsFor(available, "notes")).toEqual([
      {
        tool: "list_notes",
        prompt: "List my most recent notes in this workspace.",
      },
    ]);
    expect(promptsFor([])).toEqual([]);
  });
  it("requires a fresh success for this exact client", () => {
    const call = {
      clientId: "one",
      at: 100,
      tool: "list_notes",
      title: "List notes",
    };
    expect(
      firstAction([call, { ...call, clientId: "two", at: 120 }], "one", 100)
    ).toBeUndefined();
    expect(
      firstAction(
        [{ ...call, at: 150 }, { ...call, at: 101 }, call],
        "one",
        100
      )?.at
    ).toBe(101);
  });
});
