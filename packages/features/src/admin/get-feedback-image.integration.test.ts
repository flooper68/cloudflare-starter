import { expect, it } from "vitest";
import { seedUser } from "../../test/fixtures";
import { profileDeps } from "../../test/profile-fixtures";
import { sendFeedback } from "../feedback";
import { getFeedbackImage } from "./get-feedback-image";

it("resolves attachments by feedback ID only", async () => {
  const deps = profileDeps();
  const person = await seedUser();
  const admin = { userId: "admin" };
  const screenshot = {
    contentType: "image/png",
    base64:
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  } as const;
  const { id } = await sendFeedback(deps, person.id, {
    message: "test",
    screenshot,
  });
  expect(await getFeedbackImage(deps, admin, id)).toEqual({
    url: `data:image/png;base64,${screenshot.base64}`,
  });
  await expect(
    getFeedbackImage(deps, admin, `users/${person.id}/feedback/${id}`)
  ).rejects.toMatchObject({ kind: "not_found" });
  await deps.bucket.delete(`users/${person.id}/feedback/${id}`);
  await expect(getFeedbackImage(deps, admin, id)).rejects.toMatchObject({
    kind: "not_found",
  });
});
