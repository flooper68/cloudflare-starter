import { eq } from "drizzle-orm";
import type { Database } from "../database";
import { userSettings } from "./user-settings.schema";

export async function getOnboarding(
  deps: { db: Database },
  userId: string
): Promise<Record<string, boolean>> {
  const [row] = await deps.db
    .select({ progress: userSettings.onboarding })
    .from(userSettings)
    .where(eq(userSettings.userId, userId));
  return row?.progress ?? {};
}
