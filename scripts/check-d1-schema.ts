/** Compare the deployed schema to the latest Drizzle snapshot before publishing code. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { envFlag, fail, parseEnvironments, ROOT, wrangler } from "./lib";

const meta = join(ROOT, "packages/features/migrations/meta");
const latest = readdirSync(meta)
  .filter((name) => name.endsWith("_snapshot.json"))
  .sort()
  .at(-1);
if (!latest) fail("Missing Drizzle schema snapshot.");
const { tables } = JSON.parse(readFileSync(join(meta, latest), "utf8")) as {
  tables: Record<
    string,
    {
      name: string;
      columns: Record<string, { name: string }>;
      indexes: Record<string, { name: string }>;
    }
  >;
};
const target = process.argv[2];
if (!target || target === "all")
  fail("Specify local, develop, staging or production.");
const flags =
  target === "local"
    ? ["--local"]
    : ["--remote", ...envFlag(parseEnvironments(target)[0])];
// One read of schema metadata, independent of the number of application rows.
const query = `SELECT type AS kind, name AS object FROM sqlite_master WHERE type IN ('table','index')
 UNION ALL SELECT 'column', m.name || '.' || p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table'`;
const result = wrangler([
  "d1",
  "execute",
  "DB",
  ...flags,
  "--json",
  "--command",
  query,
]);
if (!result.ok) fail(result.stderr || "Could not read the D1 schema.");
const [response] = JSON.parse(result.stdout) as {
  results: { kind: string; object: string }[];
}[];
const found = new Set(
  response.results.map((row) => row.kind + " " + row.object)
);
const required = Object.values(tables).flatMap((table) => [
  "table " + table.name,
  ...Object.values(table.columns).map(
    (column) => "column " + table.name + "." + column.name
  ),
  ...Object.values(table.indexes).map((index) => "index " + index.name),
]);
const missing = required.filter((item) => !found.has(item));
if (missing.length)
  fail(
    "Missing D1 schema objects: " +
      missing.join(", ") +
      ". See docs/guides/how-to-setup-d1.md."
  );
console.log("Verified D1 table, column and index names for " + target);
