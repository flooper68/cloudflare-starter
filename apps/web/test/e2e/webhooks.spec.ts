import { expect, test } from "./fixtures";
import { open, sharedSession } from "./helpers";

test.use({ storageState: sharedSession });

test("owners can test, redeliver and rotate a webhook without external traffic", async ({
  page,
}) => {
  await open(page, "/app/settings/webhooks");
  await expect(page.getByRole("combobox", { name: "Receiver" })).toHaveText(
    "Simulator"
  );
  await page.getByRole("button", { name: "Add webhook" }).click();
  const saved = page.getByRole("heading", { name: "Save your signing key" });
  await expect(saved).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy key" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Show key" })).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Send test" }).click();
  const history = page.getByRole("list", { name: "Recent deliveries" });
  await expect(history.getByText("simulated").first()).toBeVisible({
    timeout: 30000,
  });
  await history.getByRole("button", { name: "Redeliver" }).first().click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Redeliver" })
    .click();
  await expect(history.getByText("webhook.test")).toHaveCount(2);
  await page.getByRole("button", { name: "Rotate key" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Rotate key" })
    .click();
  await expect(saved).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "Add webhook" })).toBeVisible();
});
