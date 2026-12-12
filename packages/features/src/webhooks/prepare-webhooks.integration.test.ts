import { expect, it } from "vitest";
import { seedUser, seedWorkspace, useCaseDeps } from "../../test/fixtures";
import { createNote, updateNote } from "../notes";
import { configureWebhook } from "./configure-webhook";
import { SIMULATOR } from "./domain";
import { listWebhooks } from "./list-webhooks";

it("creates scoped delivery intents only for successful writes to subscribed events", async () => {
  const user = await seedUser("Hook Writer");
  const owner = await seedWorkspace(user.id);
  const other = await seedWorkspace(user.id, { id: "other" });
  const deps = {
    ...useCaseDeps(),
    config: {
      BETTER_AUTH_SECRET: "app",
      OUTGOING_WEBHOOK_URLS: ["https://hooks.example.com/"],
    },
  };
  await configureWebhook(deps, owner, {
    kind: "create",
    input: { url: SIMULATOR, events: ["note.created", "note.updated"] },
  });
  await configureWebhook(deps, owner, {
    kind: "create",
    input: { url: "https://hooks.example.com/", events: ["note.created"] },
  });
  const note = await createNote(deps, owner, { title: "never sent" });
  await updateNote(deps, owner, { noteId: note.id, title: "also never sent" });
  const foreign = await createNote(deps, other, { title: "unrelated" });
  await expect(
    updateNote(deps, owner, { noteId: foreign.id, title: "wrong" })
  ).rejects.toMatchObject({ kind: "not_found" });
  const { deliveries } = await listWebhooks(deps, owner);
  expect(deliveries.map((row) => row.event).sort()).toEqual([
    "note.created",
    "note.created",
    "note.updated",
  ]);
  expect(deps.jobQueue.sent).toHaveLength(3);
  expect(JSON.stringify([deliveries, deps.jobQueue.sent])).not.toContain(
    "never sent"
  );
});
