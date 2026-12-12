import { expect, type Page, test } from "./fixtures";
import { open, readAdminAccounts, signIn } from "./helpers";

test.use({
  extraHTTPHeaders: { "cf-connecting-ip": "198.51.100.91" },
  colorScheme: "dark",
});

const toggle = (page: Page, target: "light" | "dark") =>
  page.getByRole("button", {
    name: `Switch to the ${target} theme`,
    exact: true,
  });
const save = (page: Page) =>
  page.getByRole("button", { name: "Save preferences" });
const choice = (page: Page) => page.getByLabel("Theme", { exact: true });

test("saved appearance follows the owner between app and admin, tabs, reload and system changes", async ({
  page,
  context,
}) => {
  const { admin } = readAdminAccounts();
  await signIn(page, admin);
  await open(page, "/app/dashboard");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page
    .getByRole("link", { name: "Go to Admin portal", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/overview$/);
  await expect(
    page.getByRole("heading", { name: "Admin sections" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Expand sidebar" })
  ).toBeVisible();
  await page.getByRole("link", { name: "Go to Users", exact: true }).click();
  await expect(page).toHaveTitle(/^Users · Admin/);
  await page.getByRole("link", { name: "Back to the app" }).click();
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await open(page, "/app/settings/appearance");
  await choice(page).click();
  await page.getByRole("option", { name: "System", exact: true }).click();
  await page.getByLabel("Locale", { exact: true }).fill("cs-CZ");
  await page.getByLabel("Time zone").fill("Europe/Prague");
  await save(page).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "cs-CZ");
  await expect(toggle(page, "light")).toBeEnabled();

  const portal = await context.newPage();
  await open(portal, "/admin/overview");
  await expect(portal.locator("html")).toHaveAttribute("lang", "cs-CZ");
  await expect(portal.locator("html")).not.toHaveAttribute("data-theme");
  await page.getByLabel("Time zone").fill("Europe/Paris");
  await toggle(portal, "light").click();
  await expect(toggle(portal, "dark")).toBeEnabled();
  await expect(choice(page)).toContainText("Light");
  await expect(page.getByLabel("Time zone")).toHaveValue("Europe/Paris");
  await portal.reload();
  await expect(portal.locator("html")).toHaveAttribute("data-theme", "light");
  await portal.close();

  await toggle(page, "dark").click();
  await expect(toggle(page, "light")).toBeEnabled();
  await open(page, "/admin/overview");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goBack();
  await expect(choice(page)).toContainText("Dark");
  // A bfcache restore may retain the unsaved Paris draft. A full reload must read Prague.
  await page.reload();
  await expect(page.getByLabel("Time zone")).toHaveValue("Europe/Prague");

  await choice(page).click();
  await page.getByRole("option", { name: "System", exact: true }).click();
  await page.getByLabel("Locale", { exact: true }).fill("en");
  await page.getByLabel("Time zone").fill("UTC");
  await save(page).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(toggle(page, "dark")).toBeEnabled();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(toggle(page, "light")).toBeEnabled();

  await page.route(
    /account\.settings\.update/,
    (route) => route.fulfill({ status: 503, body: "Unavailable" }),
    { times: 1 }
  );
  await toggle(page, "light").click();
  await expect(toggle(page, "light")).toBeEnabled();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await expect(choice(page)).toContainText("System");
});
