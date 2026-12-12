// Composition root for the database: every feature's tables in one Drizzle schema.
// The only module allowed to import feature internals (their *.schema.ts files).
// Use cases import the Database type from here with `import type`.

import * as accountsSchema from "./accounts/accounts.schema";
import * as userSettingsSchema from "./accounts/user-settings.schema";
import * as apiKeysSchema from "./api-keys/api-keys.schema";
import * as auditSchema from "./audit/audit.schema";
import * as billingSchema from "./billing/billing.schema";
import * as containerRunsSchema from "./container-runs/container-runs.schema";
import * as feedbackSchema from "./feedback/feedback.schema";
import * as filesSchema from "./files/files.schema";
import * as jobsSchema from "./jobs/jobs.schema";
import * as notesSchema from "./notes/notes.schema";
import * as notificationsSchema from "./notifications/notifications.schema";
import { createDb, type Db } from "./platform";
import * as privacySchema from "./privacy/privacy.schema";
import * as productAnalyticsSchema from "./product-analytics/product-analytics.schema";
import * as qaSchema from "./qa/qa.schema";
import * as outgoingWebhooksSchema from "./webhooks/webhooks.schema";
import * as workspacesSchema from "./workspaces/workspaces.schema";

export const schema = {
  ...outgoingWebhooksSchema,
  ...privacySchema,
  ...accountsSchema,
  ...userSettingsSchema,
  ...apiKeysSchema,
  ...auditSchema,
  ...billingSchema,
  ...containerRunsSchema,
  ...feedbackSchema,
  ...filesSchema,
  ...jobsSchema,
  ...notesSchema,
  ...notificationsSchema,
  ...productAnalyticsSchema,
  ...qaSchema,
  ...workspacesSchema,
};

export type Database = Db<typeof schema>;

/** The app's Drizzle client over the D1 binding (`env.DB`). */
export function createDatabase(d1: D1Database): Database {
  return createDb(d1, schema);
}
