import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "../accounts";

/** Personal correspondence with platform admins. A workspace owner cannot export it. */
export const feedback = sqliteTable(
  "feedback",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    message: text("message").notNull(),
    imageKey: text("image_key"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    index("feedback_user_idx").on(t.userId, t.createdAt),
    index("feedback_latest_idx").on(t.createdAt, t.id),
    index("feedback_image_idx").on(t.imageKey),
  ]
);
