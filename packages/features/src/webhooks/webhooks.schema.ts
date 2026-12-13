import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { workspaces } from "../workspaces";
import type { WebhookEvent } from "./domain";

export const webhookEndpoints = sqliteTable(
  "webhook_endpoints",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    events: text("events", { mode: "json" }).$type<WebhookEvent[]>().notNull(),
    // A nonce, not a signing key. The server derives keys with a dedicated HMAC domain.
    keyVersion: text("key_version").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    uniqueIndex("webhook_destination").on(table.workspaceId, table.url),
  ]
);

export const webhookDeliveries = sqliteTable(
  "webhook_deliveries",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    endpointId: text("endpoint_id")
      .notNull()
      .references(() => webhookEndpoints.id, { onDelete: "cascade" }),
    eventId: text("event_id").notNull(),
    event: text("event").$type<WebhookEvent | "webhook.test">().notNull(),
    noteId: text("note_id"),
    occurredAt: integer("occurred_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    status: text("status", {
      enum: ["queued", "retrying", "failed", "delivered", "simulated"],
    })
      .notNull()
      .default("queued"),
    attempts: integer("attempts").notNull().default(0),
    httpStatus: integer("http_status"),
    /** Seven-day history starts at completion, even after an extended backlog. */
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("webhook_history").on(table.workspaceId, table.createdAt),
    index("webhook_endpoint").on(table.endpointId),
    index("webhook_retention").on(table.createdAt),
    index("webhook_pending").on(table.status, table.createdAt),
  ]
);
