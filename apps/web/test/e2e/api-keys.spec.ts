import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "./fixtures";
import { open, sharedSession } from "./helpers";

async function capture(page: Page, step: string) {
  const dir = process.env.KEYS_EVIDENCE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((value) => {
      document.documentElement.dataset.theme = value;
    }, theme);
    await page.screenshot({
      path: join(dir, `${step}-${theme}.png`),
      animations: "disabled",
      mask: [page.getByLabel("API key", { exact: true })],
    });
  }
}

// Never retain a trace containing the one-time creation response.
test.use({
  storageState: sharedSession,
  trace: "off",
  video: "off",
  screenshot: "off",
});
test("an owner rotates two same-name keys without revoking the replacement", async ({
  page,
}) => {
  const name = "Weekly report";
  await open(page, "/app/settings/api-keys");
  await expect(page.getByText("No keys yet")).toBeVisible();
  await capture(page, "01-empty");
  const create = async () => {
    await page.getByLabel("Key name").fill(name);
    await page.getByRole("button", { name: "Create key" }).click();
    await expect(page.getByRole("button", { name: "Copy key" })).toBeFocused();
    const keyField = page.getByLabel("API key", { exact: true });
    await expect(keyField).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show key" }).click();
    await expect(keyField).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide key" }).click();
    await expect(keyField).toHaveAttribute("type", "password");
    const id = await page
      .getByText(/^Key ID /)
      .locator("code")
      .textContent();
    if (!id) throw new Error("Missing public key ID");
    await capture(page, "02-issued");
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: "Copy key" })).toHaveCount(0);
    return id;
  };
  const oldId = await create();
  const replacement = await create();
  expect(oldId).not.toBe(replacement);
  await page.reload();
  const button = (id: string) =>
    page.getByRole("button", { name: `Revoke ${name} (${id})`, exact: true });
  await expect(button(oldId)).toBeVisible();
  await capture(page, "03-rotation");
  for (const id of [oldId, replacement]) {
    await button(id).click();
    await expect(page.getByRole("alertdialog")).toContainText(id);
    if (id === oldId) await capture(page, "04-confirm");
    await page.getByRole("button", { name: "Revoke key", exact: true }).click();
    await expect(button(id)).toHaveCount(0);
    if (id === oldId) {
      await expect(button(replacement)).toBeVisible();
      await capture(page, "05-rotated");
    }
  }
  await expect(page.getByText("No keys yet")).toBeVisible();
});

test("a workspace lookup error has a retry and never enables key management", async ({
  page,
}) => {
  const workspaceRequest = /\/api\/trpc\/[^?]*workspace\.list/;
  await page.route(workspaceRequest, (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: "[]" })
  );
  await open(page, "/app/settings/api-keys");
  await expect(page.getByText("Couldn't load your workspaces")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create key" })).toHaveCount(0);
  await capture(page, "06-error");
  await page.unroute(workspaceRequest);
  await page.getByRole("button", { name: "Try again" }).first().click();
  await expect(page.getByRole("button", { name: "Create key" })).toBeVisible();
});
