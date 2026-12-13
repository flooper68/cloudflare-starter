import { expect, test } from "./fixtures";

import { open, sharedSession } from "./helpers";

// The placeholder apps as the shared user: a note from creation to the trash and back,
// and the sample Tasks board. No sign-up here.
test.use({ storageState: sharedSession });

test("notes: create, edit, comment, move to trash, restore from the trash", async ({
  page,
}) => {
  const title = `Q3 launch checklist ${Date.now()}`;

  await open(page, "/app/dashboard");
  await page.getByRole("link", { name: "Notes", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/notes$/);
  await expect(
    page.getByRole("complementary", { name: "Placeholder app" })
  ).toBeVisible();

  // Create: the new note opens.
  const newNote = page.getByRole("button", { name: "New note" });
  await expect(newNote).toHaveCount(1);
  await newNote.click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(newNote).toBeFocused();
  await newNote.click();
  await page.getByLabel("Title").fill(title);
  await page
    .getByRole("textbox", { name: /^Note/ })
    .fill("Freeze the pricing page");
  await page.getByRole("button", { name: "Create note" }).click();
  await expect(page).toHaveURL(/\/app\/notes\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  // Edit the body.
  const edit = page.getByRole("button", { name: "Edit" });
  await edit.click();
  await expect(page.getByLabel("Title")).toBeFocused();
  await page
    .getByRole("textbox", { name: /^Note/ })
    .fill("Freeze the pricing page\nRun the restore drill");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Note saved")).toBeVisible();
  await expect(edit).toBeFocused();
  await expect(page.getByText("Run the restore drill")).toBeVisible();

  // Comment.
  await page
    .getByRole("textbox", { name: "Comment" })
    .fill("The drill is booked for Thursday.");
  await page.getByRole("button", { name: "Send comment" }).click();
  await expect(
    page.getByText("The drill is booked for Thursday.")
  ).toBeVisible();

  // The list shows it with its comment, and search finds it.
  await page.getByRole("link", { name: "All notes" }).click();
  await page.getByLabel("Search notes").fill(title);
  const list = page.getByRole("listbox", { name: "Notes" });
  await expect(
    list.getByRole("option", { name: new RegExp(title) })
  ).toContainText("1 comment");

  // Move to trash: gone from the list, listed in the trash; restore brings it back.
  await list.getByRole("option", { name: new RegExp(title) }).click();
  await page.getByRole("button", { name: "Move to trash" }).click();
  await expect(page).toHaveURL(/\/app\/notes$/);
  await expect(page.getByText(`Moved "${title}" to the trash`)).toBeVisible();
  await page.getByLabel("Search notes").fill(title);
  await expect(page.getByText("No notes match")).toBeVisible();

  await page.getByRole("link", { name: "Trash", exact: true }).click();
  await page.getByRole("button", { name: `Restore ${title}` }).click();
  await expect(page.getByText(`Restored ${title}`).first()).toBeVisible();

  await page.getByRole("link", { name: "Notes", exact: true }).click();
  await page.getByLabel("Search notes").fill(title);
  await list.getByRole("option", { name: new RegExp(title) }).click();
  await expect(
    page.getByText("The drill is booked for Thursday.")
  ).toBeVisible();
});

test("a note that is gone, or a link that is no note, says so", async ({
  page,
}) => {
  for (const id of ["00000000-0000-4000-8000-000000000000", "not-a-note"]) {
    await open(page, `/app/notes/${id}`);
    await expect(page.getByText("Note not found")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open the trash" })
    ).toBeVisible();
  }
});

test("tasks: the sample board switches to a list and filters", async ({
  page,
}) => {
  await open(page, "/app/tasks");
  await expect(
    page.getByRole("complementary", { name: "Placeholder app" })
  ).toContainText("nothing is saved");
  await expect(page.getByText("6 of 6 tasks")).toBeVisible();
  await page.getByRole("radio", { name: "List" }).click();
  await expect(page.getByRole("grid", { name: "Tasks" })).toBeVisible();
});

test("notes: load another page and reset pagination on a new search", async ({
  page,
}) => {
  // Controlled pages avoid creating 51 notes in the shared test workspace.
  await page.route("**/api/trpc/*notes.list*", async (route) => {
    const url = new URL(route.request().url());
    const paths = url.pathname.split("/").at(-1)?.split(",") ?? [];
    const index = paths.indexOf("notes.list");
    const inputs = JSON.parse(url.searchParams.get("input") ?? "{}");
    const filter = inputs[index]?.query;
    const second = inputs[index]?.cursor === "1:n002";
    const response = await route.fetch();
    const results = await response.json();
    results[index] = {
      result: {
        data: {
          items: [
            {
              id: second ? "n001" : "n002",
              title: filter
                ? "Search result"
                : second
                  ? "Earlier page"
                  : "Latest page",
              excerpt: "Example",
              createdBy: null,
              updatedBy: null,
              updatedAt: "2026-12-01T10:00:00Z",
              commentCount: 0,
            },
          ],
          nextCursor: filter || second ? null : "1:n002",
        },
      },
    };
    await route.fulfill({ response, json: results });
  });
  await open(page, "/app/notes");
  const more = page.getByRole("button", { name: "Load more" });
  await expect(more).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await more.click();
  await expect(page.getByText("Earlier page")).toBeVisible();
  await expect(page.getByText("Latest page")).toBeVisible();
  await expect(more).toHaveCount(0);
  await page.getByLabel("Search notes").fill("Search");
  await expect(page.getByText("Search result", { exact: true })).toBeVisible();
  await expect(page.getByText("Earlier page")).toHaveCount(0);
});
