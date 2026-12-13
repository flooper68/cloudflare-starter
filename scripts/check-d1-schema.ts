/** Compare the deployed schema to the latest Drizzle snapshot before publishing code. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  missingSchemaObjects,
  type SnapshotTable,
  schemaQuery,
} from "./d1-schema";
import { envFlag, fail, parseEnvironments, ROOT, wrangler } from "./lib";

const meta = join(ROOT, "packages/features/migrations/meta");
const latest = readdirSync(meta)
  .filter((name) => name.endsWith("_snapshot.json"))
  .sort()
  .at(-1);
if (!latest) fail("Missing Drizzle schema snapshot.");
const snapshot = JSON.parse(readFileSync(join(meta, latest), "utf8")) as {
  tables: Record<string, SnapshotTable>;
};
const tables = Object.values(snapshot.tables);
const target = process.argv[2];
if (!target || target === "all")
  fail("Specify local, develop, staging or production.");
const flags =
  target === "local"
    ? ["--local"]
    : ["--remote", ...envFlag(parseEnvironments(target)[0])];
const result = wrangler([
  "d1",
  "execute",
  "DB",
  ...flags,
  "--json",
  "--command",
  schemaQuery(tables),
]);
if (!result.ok) fail(result.stderr || "Could not read the D1 schema.");
const missing = missingSchemaObjects(tables, JSON.parse(result.stdout));
if (missing.length)
  fail(
    "Missing D1 schema objects: " +
      missing.join(", ") +
      ". See docs/guides/how-to-setup-d1.md."
  );
console.log(`Verified D1 table, column and index names for ${target}`);
