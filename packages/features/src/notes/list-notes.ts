import { aliasedTable, and, count, desc, eq, lt, or, sql } from "drizzle-orm";

import { user } from "../accounts";
import type { Database } from "../database";
import { liveIn } from "../trash";
import { type Actor, requirePermission } from "../workspaces";
import {
  type ListNotesInput,
  listNotesInputSchema,
  type NoteSummary,
  toNoteSummary,
} from "./domain";
import { noteComments, notes } from "./notes.schema";

/** `%`, `_` and `\` match literally in a LIKE search. */
function likePattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/**
 * The live notes of the actor's workspace (not those in its trash), most recently
 * changed first, optionally only those whose title contains `query`; with their
 * people and comment counts. Two queries, whatever the page size.
 */
export async function listNotes(
  deps: { readonly db: Database },
  actor: Actor,
  input: ListNotesInput
): Promise<{
  readonly items: readonly NoteSummary[];
  readonly nextCursor: string | null;
}> {
  requirePermission(actor, "notes.read");
  const parsed = listNotesInputSchema.parse(input);
  const creator = aliasedTable(user, "creator");
  const editor = aliasedTable(user, "editor");
  const cursor = parsed.cursor;
  const before = cursor
    ? new Date(Number(cursor.slice(0, cursor.indexOf(":"))))
    : null;
  const rows = await deps.db
    .select({
      id: notes.id,
      title: notes.title,
      // Enough for the excerpt: a body can be 20,000 characters.
      body: sql<string>`substr(${notes.body}, 1, 1000)`,
      createdBy: notes.createdBy,
      createdByName: creator.name,
      createdAt: notes.createdAt,
      updatedBy: notes.updatedBy,
      updatedByName: editor.name,
      updatedAt: notes.updatedAt,
    })
    .from(notes)
    .leftJoin(creator, eq(creator.id, notes.createdBy))
    .leftJoin(editor, eq(editor.id, notes.updatedBy))
    .where(
      and(
        liveIn(notes, actor),
        cursor && before
          ? or(
              lt(notes.updatedAt, before),
              and(
                eq(notes.updatedAt, before),
                lt(notes.id, cursor.slice(cursor.indexOf(":") + 1))
              )
            )
          : undefined,
        parsed.query
          ? sql`${notes.title} LIKE ${likePattern(parsed.query)} ESCAPE '\\'`
          : undefined
      )
    )
    .orderBy(desc(notes.updatedAt), desc(notes.id))
    .limit(parsed.limit + 1);
  const page = rows.slice(0, parsed.limit);
  const last = page.at(-1);
  if (rows.length === 0) return { items: [], nextCursor: null };

  const counts = await deps.db
    .select({ noteId: noteComments.noteId, comments: count() })
    .from(noteComments)
    .where(
      and(
        eq(noteComments.workspaceId, actor.workspaceId),
        // A 100-note page plus the workspace must stay under D1's parameter ceiling.
        sql`${noteComments.noteId} in (select value from json_each(${JSON.stringify(page.map((row) => row.id))}))`
      )
    )
    .groupBy(noteComments.noteId);
  const byNote = new Map(counts.map((row) => [row.noteId, row.comments]));
  return {
    nextCursor:
      rows.length > parsed.limit && last
        ? `${last.updatedAt.getTime()}:${last.id}`
        : null,
    items: page.map((row) => toNoteSummary(row, byNote.get(row.id) ?? 0)),
  };
}
