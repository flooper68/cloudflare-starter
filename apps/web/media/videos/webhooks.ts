/** Local recorder only. Verify the simulator before subscribing or sending. */
import { go, requireLocalDemo } from "./scenes";
import type { VideoScript } from "./types";

export const webhooks: VideoScript = {
  id: "webhooks",
  signedIn: true,
  async record({ d, page, baseURL }) {
    requireLocalDemo(baseURL);
    await go(page, "/app/settings/webhooks");
    const receiver = page.getByRole("combobox", { name: "Receiver" });
    await receiver.waitFor({ state: "visible" });
    if ((await receiver.textContent())?.trim() !== "Simulator")
      throw new Error(
        "Recording requires a fresh workspace with the simulator selected"
      );
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const history = page.getByRole("list", { name: "Recent deliveries" });
    const dialog = page.getByRole("alertdialog");

    await d.placeCursor(970, 630);
    await d.step(
      0,
      "Choose a receiver",
      "Try a webhook in the simulator. No data leaves this app."
    );
    await d.moveToLocator(receiver);
    await d.pause(1400);

    await d.step(
      6,
      "Subscribe to changes",
      "Subscribe to note creation and updates. Only IDs and timing are sent."
    );
    await d.click(page.getByRole("checkbox", { name: "A note is updated" }));
    await d.pause(850);
    await d.click(button("Add webhook"));
    await page
      .getByRole("heading", { name: "Save your signing key" })
      .waitFor();

    await d.step(
      13,
      "Keep the signing key private",
      "Save the key once. A live receiver uses it to verify each event."
    );
    await button("Show key").waitFor();
    await d.moveToLocator(button("Copy key"));
    await d.pause(1600);
    await d.click(button("Done"));
    await page
      .getByRole("heading", { name: "Simulator", exact: true })
      .waitFor();
    if ((await button("Send test").count()) !== 1)
      throw new Error(
        "A second subscription is present. Start with a fresh seed."
      );

    await d.step(
      20,
      "Send a test",
      "Queue a test event and watch its status change."
    );
    await d.click(button("Send test"));
    const first = history.getByText("webhook.test", { exact: true }).first();
    await d.moveToLocator(first);
    const result = history.getByText("simulated", { exact: true }).first();
    await result.waitFor({ timeout: 30000 });
    await d.poster();

    await d.step(
      31,
      "Read the delivery log",
      "The log shows the result, attempt count and event ID."
    );
    await d.moveToLocator(result);
    await d.pause(1200);
    await d.click(history.getByText("Event ID", { exact: true }).first());
    await d.pause(1500);
    await d.click(history.getByText("Event ID", { exact: true }).first());

    await d.step(
      38,
      "Redeliver",
      "Send the same event again. Its ID stays the same."
    );
    await d.click(history.getByRole("button", { name: "Redeliver" }).first());
    await d.pause(1200);
    await d.click(dialog.getByRole("button", { name: "Redeliver" }));
    await history.getByText("webhook.test", { exact: true }).nth(1).waitFor();
    await d.end(48);
  },
};
