import {
  foreignKey,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { workspaceMembers } from "../workspaces";
import { API_KEY_SCOPES } from "./domain/api-key";

export const workspaceApiKeys = sqliteTable(
  "workspace_api_keys",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id").notNull(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    scope: text("scope", { enum: API_KEY_SCOPES }).notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    factorVerified: integer("factor_verified", { mode: "boolean" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    // A deleted membership can never reactivate a credential, even after rejoining.
    foreignKey({
      columns: [table.workspaceId, table.userId],
      foreignColumns: [workspaceMembers.workspaceId, workspaceMembers.userId],
    }).onDelete("cascade"),
    index("workspace_api_keys_expiry_idx").on(
      table.workspaceId,
      table.expiresAt
    ),
  ]
);
