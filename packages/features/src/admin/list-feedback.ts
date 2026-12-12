import { and, desc, eq, isNotNull, lt, or, sql } from "drizzle-orm";
import { user } from "../accounts";
import type { Database } from "../database";
import { feedback } from "../feedback";
import {
  type AdminActor,
  adminUserQuerySchema,
  decodeAdminCursor,
  encodeAdminCursor,
  parseAdminQuery,
} from "./domain";

export async function listFeedback(
  deps: { db: Database },
  _admin: AdminActor,
  input: { cursor?: string | undefined; limit?: number | undefined } = {}
) {
  const query = parseAdminQuery(
    adminUserQuerySchema.pick({ cursor: true, limit: true }),
    input
  );
  const cursor = query.cursor ? decodeAdminCursor(query.cursor) : null;
  const at = cursor ? new Date(cursor.createdAtMs) : null;
  const rows = await deps.db
    .select({
      id: feedback.id,
      userId: feedback.userId,
      senderName: user.name,
      message: feedback.message,
      createdAt: feedback.createdAt,
      hasScreenshot: sql<boolean>`${isNotNull(feedback.imageKey)}`.mapWith(
        Boolean
      ),
    })
    .from(feedback)
    .innerJoin(user, eq(user.id, feedback.userId))
    .where(
      cursor && at
        ? or(
            lt(feedback.createdAt, at),
            and(eq(feedback.createdAt, at), lt(feedback.id, cursor.id))
          )
        : undefined
    )
    .orderBy(desc(feedback.createdAt), desc(feedback.id))
    .limit(query.limit + 1);
  const items = rows.slice(0, query.limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      rows.length > query.limit && last
        ? encodeAdminCursor({
            createdAtMs: last.createdAt.getTime(),
            id: last.id,
          })
        : null,
  };
}
