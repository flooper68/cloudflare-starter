import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import {
  missingSchemaObjects,
  type SnapshotTable,
  schemaQuery,
} from "./d1-schema";

const tables: SnapshotTable[] = [
  {
    name: "notes",
    columns: { id: { name: "id" } },
    indexes: { byId: { name: "notes_by_id" } },
  },
  { name: "comments", columns: { id: { name: "id" } }, indexes: {} },
];

it("checks each table with direct PRAGMAs supported by remote D1", () => {
  const statements = schemaQuery(tables).split(";\n");
  expect(statements.slice(1)).toEqual([
    "PRAGMA table_info('notes')",
    "PRAGMA table_info('comments')",
  ]);
  const db = new DatabaseSync(":memory:");
  try {
    const read = () =>
      statements.map((sql) => ({
        success: true,
        results: db.prepare(sql).all() as { name: string; type: string }[],
      }));
    db.exec("CREATE TABLE notes (id INTEGER)");
    expect(missingSchemaObjects(tables, read())).toEqual([
      "index notes_by_id",
      "table comments",
      "column comments.id",
    ]);
    db.exec(
      "CREATE INDEX notes_by_id ON notes(id); CREATE TABLE comments (body TEXT)"
    );
    expect(missingSchemaObjects(tables, read())).toEqual([
      "column comments.id",
    ]);
    db.exec("ALTER TABLE comments ADD COLUMN id INTEGER");
    expect(missingSchemaObjects(tables, read())).toEqual([]);
    expect(() => missingSchemaObjects(tables, read().slice(1))).toThrow(
      "Incomplete"
    );
    expect(() =>
      missingSchemaObjects(
        tables,
        read().map((r) => ({ ...r, success: false }))
      )
    ).toThrow("Incomplete");
  } finally {
    db.close();
  }
});
