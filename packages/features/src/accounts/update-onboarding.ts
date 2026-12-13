import { sql } from "drizzle-orm";
import { recordAuditEvent } from "../audit";
import type { Database } from "../database";
import type { Clock, Ids, RequestContext } from "../kernel";
import { userSettings } from "./user-settings.schema";

/** Atomic merge, so a second tab cannot overwrite another milestone. Only changed
 * flags generate an event. Keys come from the procedure schema or milestone catalog. */
export async function updateOnboarding(
  deps: {
    db: Database;
    clock: Clock;
    ids: Ids;
    requestContext: RequestContext;
  },
  userId: string,
  flag: string,
  value: boolean
) {
  const patch = { [flag]: value };
  const [rows] = await deps.db.batch([
    deps.db
      .insert(userSettings)
      .values({ userId, onboarding: patch })
      .onConflictDoUpdate({
        target: userSettings.userId,
        set: {
          onboarding: sql`json_patch(${userSettings.onboarding},${JSON.stringify(patch)})`,
        },
        setWhere: sql`json_extract(${userSettings.onboarding},${"$." + flag}) IS NOT ${Number(value)}`,
      })
      .returning({ userId: userSettings.userId }),
    recordAuditEvent.statement(
      deps,
      deps.requestContext,
      {
        action: "account.settings_updated",
        actor: { kind: "user", userId },
        target: { type: "user", id: userId },
      },
      sql`changes() > 0`
    ),
  ]);
  return { changed: rows.length > 0 };
}
