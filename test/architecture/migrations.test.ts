import { DatabaseSync } from "node:sqlite";
/**
 * Migrations are additive. A migration that drops or renames something needs an explicit
 * `-- contract: <reason>` line, so the destructive step is a reviewed decision.
 */
import { describe, expect, it } from "vitest";

import { filesUnder, read } from "./repo";

const migrations = filesUnder("packages/features/migrations", /\.sql$/);

describe("migrations", () => {
  it.each(migrations)("%s is additive or explains why not", (path) => {
    const sql = read(path);
    const destructive = /\b(DROP|RENAME)\b/i.test(sql);
    if (destructive) {
      expect(sql, "add a `-- contract: <reason>` line").toMatch(
        /^--\s*contract:\s*\S+/m
      );
    }
  });
});

// A stripped app starts from its own regenerated baseline and has no legacy demo.
const repair = "packages/features/migrations/0001_restore_starter_tables.sql";
const inStarter = JSON.parse(read("starter-only.json")).components.every(
  (component: { status: string }) => component.status !== "stripped"
);
if (inStarter) {
  it("upgrades the populated November schema and is harmless on fresh installations", () => {
    const db = new DatabaseSync(":memory:");
    try {
      expect(migrations).toContain(repair);
      const baseline = read("packages/features/migrations/0000_init.sql");
      const attempts = "packages/features/migrations/0002_export_attempts.sql";
      expect(migrations).toContain(attempts);
      const completion =
        "packages/features/migrations/0003_webhook_completion.sql";
      expect(migrations).toContain(completion);
      db.exec(
        "CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT UNIQUE, applied_at TEXT); INSERT INTO d1_migrations(name) VALUES ('0000_init.sql')"
      );
      const affected = [
        "workspace_api_keys",
        "feedback",
        "webhook_endpoints",
        "webhook_deliveries",
      ];
      const schema = () =>
        db
          .prepare(
            "SELECT name,sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name"
          )
          .all();
      db.exec(baseline);
      const expected = schema();
      db.exec(read(repair));
      expect(schema()).toEqual(expected);
      for (const name of affected) db.exec("DROP TABLE " + name);
      db.exec(
        "INSERT INTO workspaces (id,name,kind) VALUES ('retained','Existing','shared')"
      );
      const pending = migrations
        .filter(
          (path) =>
            path <= completion &&
            !db
              .prepare("SELECT id FROM d1_migrations WHERE name=?")
              .get(path.split("/").at(-1) ?? "")
        )
        .sort();
      expect(pending).toEqual([repair, attempts, completion]);
      for (const path of pending) {
        db.exec(read(path));
        db.prepare("INSERT INTO d1_migrations(name) VALUES (?)").run(
          path.split("/").at(-1) ?? ""
        );
        if (path === repair) expect(schema()).toEqual(expected);
      }
      expect(
        db
          .prepare(
            "SELECT name FROM pragma_table_info('data_requests') WHERE name='build_attempts'"
          )
          .get()
      ).toBeTruthy();
      db.exec(
        "INSERT INTO notes(id,workspace_id,title,created_at,updated_at) VALUES ('n','retained','test',1,1)"
      );
      expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
      expect(db.prepare("SELECT name FROM workspaces").get()).toMatchObject({
        name: "Existing",
      });
    } finally {
      db.close();
    }
  });
}
