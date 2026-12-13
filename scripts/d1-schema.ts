export interface SnapshotTable {
  name: string;
  columns: Record<string, { name: string }>;
  indexes: Record<string, { name: string }>;
}

// Remote D1 permits direct PRAGMAs but rejects a join on pragma_table_info.
// Send the statements together and match each result to its table by position.
export function schemaQuery(tables: SnapshotTable[]): string {
  return [
    "SELECT type, name FROM sqlite_master WHERE type IN ('table','index')",
    ...tables.map(
      ({ name }) => `PRAGMA table_info('${name.replaceAll("'", "''")}')`
    ),
  ].join(";\n");
}

interface SchemaResult {
  results: { name: string; type: string }[];
  success: boolean;
}

export function missingSchemaObjects(
  tables: SnapshotTable[],
  responses: SchemaResult[]
): string[] {
  if (
    responses.length !== tables.length + 1 ||
    responses.some((r) => !r.success)
  )
    throw new Error(
      "Incomplete D1 schema check. Expected one catalog and one result per table."
    );
  const objects = new Set(
    responses[0].results.map((row) => `${row.type} ${row.name}`)
  );
  const missing: string[] = [];
  for (const [i, table] of tables.entries()) {
    if (!objects.has(`table ${table.name}`))
      missing.push(`table ${table.name}`);
    const columns = new Set(responses[i + 1].results.map((row) => row.name));
    for (const { name } of Object.values(table.columns))
      if (!columns.has(name)) missing.push(`column ${table.name}.${name}`);
    for (const { name } of Object.values(table.indexes))
      if (!objects.has(`index ${name}`)) missing.push(`index ${name}`);
  }
  return missing;
}
