import { product } from "@cloudflare-starter/ui/product";
import { expect, test } from "./fixtures";

import {
  latestMailMentioning,
  newAccount,
  open,
  sharedSession,
} from "./helpers";

// Multi mode (wrangler.jsonc): the shared user creates a team workspace, uploads a file,
// invites a new account; the invitee signs up from the link, accepts and opens the file;
// the owner then sees the notification badge, opens the inbox and marks it read.
// One sign-up here (see helpers.ts on the rate limit). Personal mode and invite-only
// sign-up need a server with other vars; the API tests cover them
// (docs/architecture/testing.md#known-gaps).
test.describe.configure({ mode: "serial" });

const team = `E2E Team ${Date.now().toString(36)}`;
/** The shared user's name (auth.setup.ts signs up `newAccount("shared")`): the team's owner. */
const owner = "E2E shared";
const invitee = newAccount("invitee");
const content = `Shared plan ${Date.now()}\n`;
let invitationPath = "";

test.describe("invite a teammate into a workspace", () => {
  test.use({ storageState: sharedSession });

  test("the owner creates a workspace and uploads a file into it", async ({
    page,
  }) => {
    await open(page, "/app/dashboard");
    await page.getByRole("button", { name: /workspace menu/ }).click();
    await page.getByRole("menuitem", { name: "Create workspace" }).click();
    const dialog = page.getByRole("dialog", { name: "Create workspace" });
    await dialog.getByLabel("Name").fill(team);
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(
      page.getByRole("button", { name: `${team} workspace menu` })
    ).toBeVisible();
    if (product.showcase) {
      const demos = page.getByRole("button", {
        name: "Developer demos",
        exact: true,
      });
      if ((await demos.getAttribute("aria-expanded")) === "false")
        await demos.click();
      await page.getByRole("link", { name: "Upload", exact: true }).click();
    } else await page.getByRole("link", { name: "Files", exact: true }).click();
    await page.locator("#binding-upload-file").setInputFiles({
      name: "shared-plan.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(content),
    });
    await expect(
      page.getByRole("list", { name: "Workspace files" })
    ).toContainText("shared-plan.txt");
  });

  test("the owner invites a new account from the members page", async ({
    page,
  }) => {
    await open(page, "/app/members");
    await expect(page.getByRole("heading", { name: "Members" })).toBeVisible();
    await page.getByRole("button", { name: "Invite people" }).click();
    const dialog = page.getByRole("dialog", { name: "Invite people" });
    await dialog.getByLabel("Email").fill(invitee.email);
    await dialog.getByRole("button", { name: "Send invitation" }).click();
    await expect(
      page.getByText(`Invitation sent to ${invitee.email}`)
    ).toBeVisible();
    await expect(page.getByRole("table", { name: "Members" })).toContainText(
      invitee.email
    );

    const link = /https?:\/\/[^\s]+\/invite\/[0-9a-f]{64}/.exec(
      latestMailMentioning(team)
    )?.[0];
    expect(link).toBeTruthy();
    invitationPath = new URL(link as string).pathname;
  });
});

test("the invitee signs up from the link, joins and opens the shared file", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();

  await open(page, invitationPath);
  await expect(
    page.getByRole("heading", { name: `Join ${team}` })
  ).toBeVisible();
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/sign-up\?next=/);
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  await page.getByLabel("Name").fill(invitee.name);
  await page.getByLabel("Email").fill(invitee.email);
  await page.getByLabel("Password").fill(invitee.password);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(new RegExp(`${invitationPath}$`));
  // The redirect can show SSR markup before the invitation's click handler hydrates.
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  await page.getByRole("button", { name: "Accept and join" }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
  await expect(
    page.getByRole("button", { name: `${team} workspace menu` })
  ).toBeVisible();

  // A member's command palette: account settings, but no workspace settings, no invite
  // and no admin portal (the sidebar has no Admin either).
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Search and jump" });
  const search = palette.getByRole("combobox");
  await search.fill("settings");
  await expect(
    palette.getByRole("option", { name: "Settings: Account" })
  ).toBeVisible();
  await expect(
    palette.getByRole("option", { name: "Settings: Workspace" })
  ).toHaveCount(0);
  if (process.env.COMMAND_PALETTE_EVIDENCE_DIR) {
    await page.screenshot({
      animations: "disabled",
      path: `${process.env.COMMAND_PALETTE_EVIDENCE_DIR}/member-settings.png`,
    });
  }
  await search.fill("admin");
  await expect(palette.getByText(/No results for/)).toBeVisible();
  await expect(palette.getByRole("option", { name: "Admin" })).toHaveCount(0);
  await search.fill("invite");
  await expect(
    palette.getByRole("option", { name: "Invite member" })
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  if (product.showcase) {
    const demos = page.getByRole("button", {
      name: "Developer demos",
      exact: true,
    });
    if ((await demos.getAttribute("aria-expanded")) === "false")
      await demos.click();
    await page.getByRole("link", { name: "Upload", exact: true }).click();
  } else await page.getByRole("link", { name: "Files", exact: true }).click();
  const file = page
    .getByRole("list", { name: "Workspace files" })
    .getByRole("link", { name: "shared-plan.txt" });
  const href = await file.getAttribute("href");
  const response = await page.request.get(href as string);
  expect(response.status()).toBe(200);
  expect(await response.text()).toBe(content);

  // A member reaching an owner-only page gets the 403 view naming the owner.
  await open(page, "/app/settings/workspace");
  const noAccess = page.getByRole("region", { name: "No access" });
  await expect(noAccess).toContainText("You don't have access to this");
  await expect(noAccess).toContainText(
    `Ask ${owner}, the owner of ${team}, if you need it.`
  );
  await noAccess.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);

  await context.close();
});

test.describe("the owner hears that the invitee joined", () => {
  test.use({ storageState: sharedSession });

  test("the bell shows the unread notification; opening the inbox and marking it read clears it", async ({
    page,
  }) => {
    // The notification is written by a queued job: reload until the inbox shows it. The
    // shared user may already have other unread notices (a container demo run), so wait
    // for this one, not just the badge.
    const unread = page.getByRole("button", {
      name: /^Notifications, \d+ unread$/,
    });
    const panel = page.getByRole("dialog", { name: "Notifications" });
    const title = `${invitee.name} joined ${team}`;
    await expect(async () => {
      await open(page, "/app/dashboard");
      await unread.click({ timeout: 2_000 });
      await expect(panel.getByRole("link", { name: title })).toBeVisible({
        timeout: 2_000,
      });
    }).toPass({ timeout: 30_000 });
    await panel.getByRole("radio", { name: "Unread" }).click();
    await panel.getByRole("button", { name: `Mark read: ${title}` }).click();
    await expect(panel.getByRole("link", { name: title })).toBeHidden();
    await page.keyboard.press("Escape");

    await open(page, "/app/notifications");
    await expect(
      page.getByRole("list", { name: "Notifications" })
    ).toContainText(title);
  });
});
