import { inArray } from "drizzle-orm";
import type { Database } from "../database";
import { feedback } from "./feedback.schema";

export async function findReferencedFeedbackKeys(
  deps: { db: Database },
  keys: readonly string[]
): Promise<ReadonlySet<string>> {
  const found = new Set<string>();
  for (let offset = 0; offset < keys.length; offset += 50) {
    const rows = await deps.db
      .select({ key: feedback.imageKey })
      .from(feedback)
      .where(inArray(feedback.imageKey, keys.slice(offset, offset + 50)));
    for (const row of rows) if (row.key) found.add(row.key);
  }
  return found;
}
