/**
 * agents, 1:15. Ada signed in, no agents connected. Storyboard:
 * plans/home-docs-v2.md, section 12 (the Brain spec).
 */
import { AGENT_NAME } from "../lib/agent";
import { LIVE } from "../lib/seed";
import {
  connect,
  go,
  noteTitle,
  requireLocalDemo,
  settle,
  sidebarLink,
  summary,
  titles,
} from "./scenes";
import type { VideoScript } from "./types";

export const agents: VideoScript = {
  id: "agents",
  signedIn: true,
  async record({ d, page, baseURL, seed, agent: newAgent }) {
    requireLocalDemo(baseURL);
    const agent = newAgent();
    await go(page, "/app/settings/connected-agents");
    await page.getByText("No agents connected", { exact: true }).waitFor();
    await d.placeCursor(900, 600);

    await d.step(0, "No agents connected yet", "No agents connected yet.");
    await d.pause(1500);
    await d.moveToLocator(
      page.getByRole("heading", { name: "Connected agents", level: 2 })
    );

    await d.step(8, "An agent asks to connect", "An agent asks to connect.");
    await d.showConsole();
    await connect(d, agent, {
      onConsent: async () => {
        await d.step(
          16,
          "Review access",
          "You see what it may do, then allow it."
        );
        await d.moveToLocator(page.getByText("It will be able to"));
        await d.pause(2500);
      },
    });

    await d.step(26, "It reads your notes", "It reads your notes.");
    await go(page, "/app/notes");
    await d.showConsole();
    await d.pause(800);
    const listed = await agent.call("list_notes", {});
    if (!listed.ok) throw new Error("The demo agent could not read notes");
    await d.agentSays({
      call: "list_notes",
      result: summary(listed, titles),
      ok: listed.ok,
    });

    await d.step(
      34,
      "It writes a note",
      "Refresh Notes to see the note the agent just wrote."
    );
    const created = await agent.call("create_note", LIVE.agentNote);
    if (!created.ok) throw new Error("The demo agent could not write a note");
    await d.agentSays({
      call: `create_note  "${LIVE.agentNote.title}"`,
      result: summary(created, () => "created"),
      ok: created.ok,
    });
    await d.pause(600);
    await page.reload();
    await settle(page);
    await d.showConsole();
    await d.moveToLocator(noteTitle(page, LIVE.agentNote.title));
    await d.poster();

    await d.step(
      44,
      "Same permissions as you",
      "Same permissions as you, nothing more."
    );
    const denied = await agent.call("list_notes", {
      workspaceId: seed.otherWorkspaceId,
    });
    if (denied.ok)
      throw new Error("Expected the other workspace to be unavailable");
    await d.agentSays({
      call: "list_notes  in Grace's personal workspace",
      result: summary(denied),
      ok: denied.ok,
    });
    await d.pause(2000);

    await d.step(
      52,
      "Settings › Connected agents",
      "Every agent you allowed, in one place."
    );
    await d.click(sidebarLink(page, "Settings"));
    await settle(page);
    await d.click(
      page
        .getByRole("navigation", { name: "Settings" })
        .getByRole("link", { name: "Connected agents", exact: true })
    );
    await settle(page);
    await d.showConsole();
    await d.moveToLocator(
      page
        .getByRole("list", { name: "Connected agents" })
        .getByText(AGENT_NAME, { exact: true })
    );

    await d.step(62, "Disconnect it", "Disconnect it.");
    await d.click(
      page.getByRole("button", { name: `Disconnect ${AGENT_NAME}` })
    );
    const dialog = page.getByRole("alertdialog");
    await d.pause(900);
    await d.click(dialog.getByRole("button", { name: "Disconnect" }));
    await page.getByText("Agent disconnected").waitFor();

    await d.step(69, "Its next call is refused", "Its next call is refused.");
    const refused = await agent.call("list_notes", {});
    if (refused.status !== 401)
      throw new Error("Expected a disconnected agent to be refused");
    await d.agentSays({
      call: "list_notes",
      result: summary(refused),
      ok: refused.ok,
    });
    await d.end(75);
  },
};
