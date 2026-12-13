import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "./fixtures";
import { open, sharedSession } from "./helpers";

const evidence = process.env.AGENTS_EVIDENCE_DIR;
test.use({
  storageState: sharedSession,
  video: evidence ? "on" : "retain-on-failure",
});
async function capture(page: Page, step: string) {
  if (!evidence) return;
  mkdirSync(evidence, { recursive: true });
  for (const theme of ["dark", "light"]) {
    await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
    }, theme);
    await page.screenshot({
      path: join(evidence, step + "-" + theme + ".png"),
      animations: "disabled",
    });
  }
}
test("checklist preferences survive reload and can be restored", async ({
  page,
}) => {
  await open(page, "/app/dashboard");
  const list = page.getByRole("list", { name: "Get started" });
  await expect(list).toBeVisible();
  const skip = list.getByRole("button", {
    name: "Skip Turn on two-factor authentication",
  });
  await capture(page, "dashboard");
  await skip.click();
  const restore = page.getByRole("button", {
    name: "Restore · Turn on two-factor authentication",
  });
  await expect(restore).toBeVisible();
  await page.reload();
  await expect(restore).toBeVisible();
  await capture(page, "skipped");
  await restore.click();
  await expect(skip).toBeVisible();
  await page.getByRole("button", { name: "Dismiss checklist" }).click();
  const reopen = page.getByRole("button", { name: "Show checklist" });
  await expect(reopen).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Recently updated" })
  ).toBeVisible();
  await page.reload();
  await expect(reopen).toBeVisible();
  await capture(page, "dismissed");
  await reopen.click();
  await expect(list).toBeVisible();
  await list.getByRole("link", { name: "Get connected" }).click();
  await expect(
    page.getByRole("heading", { name: "Choose your AI assistant" })
  ).toBeVisible();
});
