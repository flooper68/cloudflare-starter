/**
 * tour, 1:30. Signed out on `/`. Storyboard: plans/home-docs-v2.md, section 12, with
 * two changes for today's app: Ada signs in (the seed made her account) instead of
 * signing up, and the invite goes to Katherine (Grace is already a member).
 */
import { DEMO, LIVE } from "../lib/seed";
import {
  connect,
  go,
  noteTitle,
  requireLocalDemo,
  settle,
  sidebarLink,
  summary,
} from "./scenes";
import type { VideoScript } from "./types";

export const tour: VideoScript = {
  id: "tour",
  signedIn: false,
  async record({ d, page, baseURL, agent: newAgent }) {
    requireLocalDemo(baseURL);
    const agent = newAgent();
    await go(page, "/");
    await d.placeCursor(1000, 520);

    await d.step(
      0,
      "A small app your agents can use",
      "Cloudflare Starter gives you a workspace for people and agents."
    );
    await d.pause(2500);
    await d.moveTo(1100, 400);
    await d.pause(1500);
    await d.moveToLocator(
      page.getByRole("banner").getByRole("link", { name: "Sign in" })
    );

    await d.step(
      8,
      "The demo is the starter",
      "Sign in to explore the sample workspace."
    );
    await d.click(
      page.getByRole("banner").getByRole("link", { name: "Sign in" })
    );
    await settle(page);
    await d.type(page.getByLabel("Email", { exact: true }), DEMO.owner.email);
    await d.type(
      page
        .getByLabel("Password", { exact: true })
        .and(page.locator('input[type="password"]')),
      DEMO.owner.password
    );
    await d.click(page.getByRole("button", { name: "Sign in", exact: true }));
    await page.waitForURL(/\/app\/dashboard$/);
    await settle(page);

    await d.step(
      18,
      "Explore the dashboard",
      "Find your workspace tools and connections on the dashboard."
    );
    await d.moveToLocator(
      page.getByRole("heading", { name: "Explore your workspace", exact: true })
    );
    await d.pause(1500);
    await d.moveToLocator(
      page.getByRole("heading", { name: "Connections", exact: true })
    );

    await d.step(
      28,
      "An agent asks for access",
      "An agent asks for access. You allow it."
    );
    await connect(d, agent);
    await d.pause(800);
    await go(page, "/app/dashboard");
    await d.showConsole();

    await d.step(
      38,
      "Write a note",
      "The agent creates a note with your workspace permissions."
    );
    const created = await agent.call("create_note", LIVE.agentNote);
    if (!created.ok) throw new Error("The demo agent could not write a note");
    await d.agentSays({
      call: `create_note  "${LIVE.agentNote.title}"`,
      result: summary(created, () => "created"),
      ok: created.ok,
    });
    await d.pause(700);
    await d.click(sidebarLink(page, "Notes"));
    await settle(page);
    await d.moveToLocator(noteTitle(page, LIVE.agentNote.title));
    await d.poster();
    await d.pause(1200);
    await d.hideConsole();

    await d.step(48, "Invite your team", "Invite your team.");
    await d.click(sidebarLink(page, "Members"));
    await settle(page);
    await d.click(page.getByRole("button", { name: "Invite people" }));
    const dialog = page.getByRole("dialog", { name: "Invite people" });
    await d.type(dialog.getByLabel("Email"), LIVE.invitee);
    await d.click(dialog.getByRole("button", { name: "Send invitation" }));
    await page
      .getByRole("table", { name: "Members" })
      .getByText(LIVE.invitee, { exact: true })
      .waitFor();

    await d.step(58, "Plans and limits", "Plans and limits are built in.");
    await d.click(sidebarLink(page, "Billing"));
    await settle(page);
    await d.moveToLocator(page.getByText("Usage", { exact: true }));
    await d.pause(1200);
    await d.moveToLocator(page.getByText("Seats", { exact: true }).last());

    await d.step(
      68,
      "Check service health",
      "Open the admin overview to check the services behind your app."
    );
    await d.click(sidebarLink(page, "Admin"));
    await settle(page);
    await d.moveToLocator(page.getByText("Health", { exact: true }).first());
    await d.pause(1500);
    await d.click(page.getByRole("button", { name: "Check again" }));

    await d.step(
      78,
      "The $5 plan",
      "The $5 monthly plan includes usage allowances. Extra usage costs more."
    );
    await go(page, "/");
    // The section, from its "$5/month" to the receipt, in the middle of the screen.
    await page
      .locator("#costs-title")
      .evaluate((heading) => heading.scrollIntoView({ block: "center" }));
    await d.moveToLocator(page.locator("#costs-title"));

    await d.step(
      85,
      "Start a project",
      "Open the GitHub template to start your own project."
    );
    await go(page, "/");
    await d.moveToLocator(
      page.getByRole("link", { name: "View on GitHub" }).first()
    );
    await d.end(90);
  },
};
