import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "./fixtures";
import { open, sharedSession } from "./helpers";

async function capture(page: Page, name: string) {
  const directory = process.env.FEEDBACK_EVIDENCE_DIR;
  if (!directory) return;
  mkdirSync(directory, { recursive: true });
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((value) => {
      document.documentElement.dataset.theme = value;
    }, theme);
    await page.screenshot({
      path: join(directory, `${name}-${theme}.png`),
      animations: "disabled",
    });
  }
}

test.use({ storageState: sharedSession });

test("feedback requires text and supports preview, removal, and a second submission", async ({
  page,
}) => {
  await open(page, "/app/dashboard");
  await page.getByRole("link", { name: "Send feedback" }).click();
  const send = page.getByRole("button", { name: "Send feedback", exact: true });
  await expect(send).toBeDisabled();
  await capture(page, "form");
  const message = page.getByLabel("Your message");
  await message.fill("Please add a keyboard shortcut.");
  const file = page.getByLabel("Screenshot", { exact: false });
  await file.setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("nothing"),
  });
  await expect(page.getByText(/Choose a PNG/)).toBeVisible();
  await capture(page, "invalid");
  await expect(send).toBeDisabled();
  await file.setInputFiles({
    name: "example.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64"
    ),
  });
  await expect(page.getByAltText("Screenshot preview")).toBeVisible();
  await capture(page, "preview");
  await page.getByRole("button", { name: "Remove screenshot" }).click();
  await expect(page.getByAltText("Screenshot preview")).toHaveCount(0);
  await send.click();
  await expect(page.getByText("Thanks for your feedback.")).toBeVisible();
  await capture(page, "confirmation");
  await page.getByRole("button", { name: "Send another message" }).click();
  await expect(message).toHaveValue("");
  await expect(send).toBeDisabled();
  await message.fill("Please let us filter notes by label.");
  await file.setInputFiles({
    name: "notes.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64"
    ),
  });
  await expect(page.getByAltText("Screenshot preview")).toBeVisible();
  await send.click();
  await expect(page.getByText("Thanks for your feedback.")).toBeVisible();
});
