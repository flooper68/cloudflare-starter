/**
 * A workspace owner grants a reporting script temporary read access, then revokes it.
 * Only record against the disposable local seed. Never reveal or copy the generated value.
 */
import { go, requireLocalDemo } from "./scenes";
import type { VideoScript } from "./types";

export const apiKeys: VideoScript = {
  id: "api-keys",
  signedIn: true,
  async record({ d, page, baseURL }) {
    requireLocalDemo(baseURL);
    await go(page, "/app/settings/api-keys");
    await page.getByText("No keys yet").waitFor();
    await d.placeCursor(540, 230);
    await d.step(
      0,
      "Workspace API keys",
      "Give a script access to one workspace’s notes."
    );
    await d.moveToLocator(
      page
        .getByRole("navigation", { name: "Settings" })
        .getByRole("link", { name: "API keys", exact: true })
    );

    await d.step(
      5,
      "Name the integration",
      "Use a name you will recognize when you rotate the key."
    );
    await d.type(page.getByLabel("Key name"), "Weekly report");

    await d.step(11, "Read access", "A report only needs to read notes.");
    await d.click(page.getByRole("combobox", { name: "Access" }));
    await d.pause(1100);
    await d.click(
      page.getByRole("option", { name: "Read notes", exact: true })
    );

    await d.step(17, "Short expiry", "Limit access to the next seven days.");
    await d.click(page.getByRole("combobox", { name: "Expires in" }));
    await d.click(page.getByRole("option", { name: "7 days", exact: true }));
    await page
      .getByRole("combobox", { name: "Expires in" })
      .getByText("7 days", { exact: true })
      .waitFor();
    await d.poster();

    await d.step(
      23,
      "Create a key",
      "Copy the value once and save it in your secret manager."
    );
    await d.click(page.getByRole("button", { name: "Create key" }));
    await page
      .getByLabel("API key", { exact: true })
      .and(page.locator('input[type="password"]'))
      .waitFor();
    await page.getByRole("button", { name: "Show key", exact: true }).waitFor();
    await d.moveToLocator(page.getByRole("button", { name: "Copy key" }));
    await d.pause(1100);
    await d.click(page.getByRole("button", { name: "Done" }));

    await d.step(
      30,
      "Check the ID",
      "Use the public ID to tell two keys with the same name apart."
    );
    const row = page
      .getByRole("list", { name: "Unexpired keys" })
      .getByRole("listitem")
      .filter({ hasText: "Weekly report" });
    await d.moveToLocator(row.locator("code"));
    await d.pause(900);
    await d.click(row.getByRole("button", { name: /^Revoke Weekly report/ }));

    await d.step(
      36,
      "Revoke access",
      "Revoke the key to stop new requests immediately."
    );
    await d.click(
      page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Revoke key", exact: true })
    );
    await page.getByText("No keys yet").waitFor();
    await d.end(42);
  },
};
