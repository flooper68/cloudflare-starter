import { expect, it } from "vitest";
import { seedUser } from "../../test/fixtures";
import { profileDeps } from "../../test/profile-fixtures";
import { sendFeedback } from "../feedback";
import { listFeedback } from "./list-feedback";

it("pages across senders with tied timestamps and no raw storage references", async () => {
  const deps = profileDeps();
  const admin = { userId: "admin" };
  const first = await seedUser();
  const second = await seedUser("Other");
  expect(await listFeedback(deps, admin)).toEqual({
    items: [],
    nextCursor: null,
  });
  await sendFeedback(deps, first.id, { message: "one" });
  await sendFeedback(deps, second.id, {
    message: "two",
    screenshot: {
      contentType: "image/png",
      base64:
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    },
  });
  const page = await listFeedback(deps, admin, { limit: 1 });
  expect(page.items).toMatchObject([
    { message: "two", userId: second.id, hasScreenshot: true },
  ]);
  expect(page.items[0]).not.toHaveProperty("imageKey");
  expect(
    await listFeedback(deps, admin, { cursor: page.nextCursor ?? "" })
  ).toMatchObject({
    items: [{ message: "one", hasScreenshot: false }],
    nextCursor: null,
  });
  await expect(listFeedback(deps, admin, { cursor: "bad" })).rejects.toThrow();
});
