import { expect, it } from "vitest";
import { seedUser } from "../../test/fixtures";
import { profileDeps } from "../../test/profile-fixtures";
import { findReferencedFeedbackKeys } from "./find-referenced-feedback-keys";
import { sendFeedback } from "./send-feedback";

it("reconciliation preserves only submitted feedback images", async () => {
  const deps = profileDeps();
  const person = await seedUser();
  const { id } = await sendFeedback(deps, person.id, {
    message: "test",
    screenshot: {
      contentType: "image/png",
      base64:
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    },
  });
  const key = `users/${person.id}/feedback/${id}`;
  expect(
    await findReferencedFeedbackKeys(deps, [...Array(51).fill("unknown"), key])
  ).toEqual(new Set([key]));
});
