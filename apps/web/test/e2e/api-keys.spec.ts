import { expect, test } from "./fixtures";
import { open, sharedSession } from "./helpers";

test.use({
  storageState: sharedSession,
  trace: "off",
  video: "off",
  screenshot: "off",
});
test("an owner creates a scoped key, dismisses its single copy and revokes it", async ({
  page,
}) => {
  const label = `Reports ${Date.now()}`;
  await open(page, "/app/settings/api-keys");
  await page.getByLabel("Key name").fill(label);
  await page.getByRole("button", { name: "Create key" }).click();
  await expect(page.getByRole("button", { name: "Copy key" })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: "Copy key" })).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: `Revoke ${label}` }).click();
  await page.getByRole("button", { name: "Revoke key", exact: true }).click();
  await expect(page.getByText("API key revoked")).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Revoke ${label}` })
  ).toHaveCount(0);
});
