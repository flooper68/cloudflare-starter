/** Feedback, 36 seconds. Only the local sample account and seeded notes appear. */
import { DEMO } from "../lib/seed";
import { go, noteTitle, requireLocalDemo, settle, sidebarLink } from "./scenes";
import type { VideoScript } from "./types";

export const feedback: VideoScript = {
  id: "feedback",
  signedIn: true,
  async record({ d, page, baseURL }) {
    requireLocalDemo(baseURL);
    const message = "Could we filter notes by label?";
    await go(page, "/app/notes");
    await noteTitle(page, DEMO.notes[0].title).waitFor();
    await d.placeCursor(880, 570);
    // A local file selected by the user. The app itself never captures the screen.
    const buffer = await page.screenshot({
      type: "jpeg",
      quality: 82,
      animations: "disabled",
    });

    await d.step(
      0,
      "From Notes to feedback",
      "Have an idea? Choose Send feedback in the sidebar."
    );
    await d.pause(1000);
    await d.click(sidebarLink(page, "Send feedback"));
    await settle(page);
    await d.step(5, "Write a message", "Describe what would help you.");
    await d.type(page.getByLabel("Your message"), message);

    await d.step(
      11,
      "Add a screenshot",
      "Choose a file and check the preview for private details."
    );
    const attachment = page.getByLabel("Screenshot", { exact: false });
    await d.moveToLocator(attachment);
    await d.pause(450);
    await attachment.setInputFiles({
      name: "notes.jpg",
      mimeType: "image/jpeg",
      buffer,
    });
    const preview = page.getByAltText("Screenshot preview");
    await d.moveToLocator(preview);
    await preview.evaluate((image: HTMLImageElement) => image.decode());
    await d.poster();

    await d.step(
      17,
      "Send to the admins",
      "Your message and screenshot go to the app admins."
    );
    await d.click(
      page.getByRole("button", { name: "Send feedback", exact: true })
    );
    await page.getByText("Thanks for your feedback.").waitFor();
    await d.pause(1300);

    await d.step(
      23,
      "Read feedback",
      "In the admin portal, open Feedback to see the newest messages first."
    );
    await d.click(sidebarLink(page, "Admin"));
    await settle(page);
    await d.click(sidebarLink(page, "Feedback"));
    await d.moveToLocator(page.getByText(message, { exact: true }));

    await d.step(
      30,
      "View an attachment",
      "Admins can open an attachment right beside the message."
    );
    await d.click(
      page.getByRole("button", { name: "View screenshot" }).first()
    );
    await d.moveToLocator(
      page.getByAltText("Screenshot submitted with this message")
    );
    await d.end(36);
  },
};
