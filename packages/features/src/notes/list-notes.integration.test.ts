import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import {
  limitedTestDb,
  seedUser,
  seedWorkspace,
  useCaseDeps,
} from "../../test/fixtures";
import { addNoteComment } from "./add-note-comment";
import { createNote } from "./create-note";
import { listNotes } from "./list-notes";
import { trashNote } from "./trash-note";
import { updateNote } from "./update-note";

describe("listNotes", () => {
  it("lists live notes of the workspace only, most recently changed first, with people and comment counts", async () => {
    const ada = await seedUser("Ada List");
    const grace = await seedUser("Grace List");
    const actor = await seedWorkspace(ada.id, { id: "ws-notes-list" });
    const other = await seedWorkspace(grace.id, { id: "ws-notes-list-other" });

    const older = await createNote(
      useCaseDeps("2026-11-01T09:00:00.000Z"),
      actor,
      { title: "Interview notes", body: "\nBabbage and Co\nSecond line" }
    );
    const newer = await createNote(
      useCaseDeps("2026-11-02T09:00:00.000Z"),
      actor,
      { title: "Pricing page copy" }
    );
    const trashed = await createNote(
      useCaseDeps("2026-11-03T09:00:00.000Z"),
      actor,
      { title: "Old draft" }
    );
    await trashNote(useCaseDeps("2026-11-04T09:00:00.000Z"), actor, {
      noteId: trashed.id,
    });
    await createNote(useCaseDeps(), other, { title: "Someone else's" });
    // Editing the older note moves it to the top; a comment is counted.
    await updateNote(useCaseDeps("2026-11-05T09:00:00.000Z"), actor, {
      noteId: older.id,
      title: "Interview notes · Babbage and Co",
    });
    await addNoteComment(useCaseDeps(), actor, {
      noteId: older.id,
      body: "Booked for Thursday",
    });

    const { items } = await listNotes(useCaseDeps(), actor, {});
    expect(items.map((note) => note.id)).toEqual([older.id, newer.id]);
    expect(items[0]).toEqual({
      id: older.id,
      title: "Interview notes · Babbage and Co",
      excerpt: "Babbage and Co",
      createdBy: { userId: ada.id, name: "Ada List" },
      createdAt: "2026-11-01T09:00:00.000Z",
      updatedBy: { userId: ada.id, name: "Ada List" },
      updatedAt: "2026-11-05T09:00:00.000Z",
      commentCount: 1,
    });
    expect(items[1]?.commentCount).toBe(0);
  });

  it("searches titles case-insensitively, with % and _ matched literally", async () => {
    const ada = await seedUser("Ada Search");
    const actor = await seedWorkspace(ada.id, { id: "ws-notes-search" });
    await createNote(useCaseDeps(), actor, { title: "Q3 launch checklist" });
    await createNote(useCaseDeps(), actor, { title: "100% done" });
    await createNote(useCaseDeps(), actor, { title: "Support macros" });

    const titles = async (query: string) =>
      (await listNotes(useCaseDeps(), actor, { query })).items.map(
        (note) => note.title
      );
    expect(await titles("LAUNCH")).toEqual(["Q3 launch checklist"]);
    expect(await titles("%")).toEqual(["100% done"]);
    expect(await titles("_")).toEqual([]);
  });

  it("is empty for a workspace without notes", async () => {
    const ada = await seedUser("Ada Empty");
    const actor = await seedWorkspace(ada.id, { id: "ws-notes-empty" });
    expect(await listNotes(useCaseDeps(), actor, {})).toEqual({
      items: [],
      nextCursor: null,
    });
  });
});

it("pages 101 identical titles and times without missing or repeating a note", async () => {
  const actor = await seedWorkspace((await seedUser("Notes pages")).id, {
    id: "pages",
  });
  await env.DB.prepare(
    "WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<101) INSERT INTO notes(id,workspace_id,title,created_at,updated_at) SELECT printf('n%03d',i),?,'Same',1,1 FROM seq"
  )
    .bind(actor.workspaceId)
    .run();
  const input = { query: "Same", limit: 100 };
  const page = await listNotes(
    { ...useCaseDeps(), db: limitedTestDb() },
    actor,
    input
  );
  expect(page.items).toHaveLength(100);
  expect(page.nextCursor).toBe("1:n002");
  const last = await listNotes(
    { ...useCaseDeps(), db: limitedTestDb() },
    actor,
    {
      ...input,
      cursor: page.nextCursor ?? "",
    }
  );
  expect(last.items.map((n) => n.id)).toEqual(["n001"]);
  expect(last.nextCursor).toBeNull();
  expect(new Set([...page.items, ...last.items].map((n) => n.id)).size).toBe(
    101
  );
});
