import { product } from "@cloudflare-starter/ui/product";
import { expect, test } from "./fixtures";
import { open, sharedSession } from "./helpers";

test.use({ storageState: sharedSession });

test("the dashboard guides people to work and separates the demos", async ({
  page,
}) => {
  await open(page, "/app/dashboard");
  const navigation = page.getByRole("navigation", { name: "Main" });
  const demo = navigation.getByRole("button", { name: "Developer demos" });
  if (product.showcase) {
    await expect(demo).toHaveAttribute("aria-expanded", "true");
    await expect(
      navigation.getByRole("link", { name: "Upload" })
    ).toBeVisible();
    await demo.click();
    await expect(demo).toHaveAttribute("aria-expanded", "false");
    await expect(navigation.getByRole("link", { name: "Upload" })).toBeHidden();
    await demo.click();
    await expect(
      navigation.getByRole("link", { name: "Upload" })
    ).toBeVisible();
  } else {
    await expect(demo).toHaveCount(0);
    await expect(navigation.getByRole("link", { name: "Files" })).toBeVisible();
  }
  await expect(
    page.getByRole("heading", { name: "Explore your workspace" })
  ).toBeVisible();
  await page.getByRole("link", { name: "Go to API keys", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/settings\/api-keys$/);
  await expect(
    page.getByRole("heading", { name: "API keys", exact: true })
  ).toBeVisible();
  await navigation.getByRole("link", { name: "Dashboard" }).click();
  await page.getByRole("link", { name: "New note", exact: true }).click();
  await expect(page.getByLabel("Title", { exact: true })).toBeFocused();
});

test("the same mobile drawer opens and switches settings sections", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/app/dashboard");
  const toggle = page.getByRole("button", { name: "Open navigation" });
  const drawer = page.getByRole("dialog", { name: "Navigation" });
  await toggle.click();
  await expect(
    drawer.getByRole("link", {
      name: product.showcase ? "Upload" : "Files",
      exact: true,
    })
  ).toBeInViewport();
  await expect(
    drawer.getByRole("link", { name: "Settings", exact: true })
  ).toBeInViewport();
  await drawer.getByRole("button", { name: "Close navigation" }).click();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await drawer.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Account settings" })
  ).toBeVisible();
  await toggle.click();
  const settings = drawer.getByRole("navigation", { name: "Settings" });
  await settings.getByRole("link", { name: "Appearance & language" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByLabel("Theme", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Switch to the .* theme/ })
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);
});

test("the bell opens the inbox and settings without duplicate sidebar entries", async ({
  page,
}) => {
  await open(page, "/app/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: /Notifications/ })).toHaveCount(0);
  const bell = page.getByRole("button", { name: /^Notifications(?:,|$)/ });
  const panel = page.getByRole("dialog", { name: "Notifications" });
  await bell.click();
  await panel.getByRole("link", { name: "View all" }).click();
  await expect(page).toHaveURL(/\/app\/notifications$/);
  await bell.click();
  await panel.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/app\/notifications\/preferences$/);
});
