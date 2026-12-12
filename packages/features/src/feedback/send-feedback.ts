import { sql } from "drizzle-orm";
import type { z } from "zod";
import { recordAuditEvent } from "../audit";
import type { Database } from "../database";
import {
  type Clock,
  DomainError,
  type Ids,
  type RequestContext,
} from "../kernel";
import { decodeScreenshot, feedbackInputSchema } from "./domain/input";

/** The caller provides the authenticated user id, never a request parameter. */
export async function sendFeedback(
  deps: {
    db: Database;
    bucket: R2Bucket;
    clock: Clock;
    ids: Ids;
    requestContext: RequestContext;
  },
  userId: string,
  input: z.input<typeof feedbackInputSchema>
) {
  const { message, screenshot } = feedbackInputSchema.parse(input);
  const id = deps.ids.uuid();
  const imageKey = screenshot ? `users/${userId}/feedback/${id}` : null;
  if (screenshot && imageKey) {
    const { bytes, contentType } = decodeScreenshot(screenshot);
    await deps.bucket.put(imageKey, bytes, { httpMetadata: { contentType } });
  }
  try {
    // A single statement also covers concurrent submissions and account erasure.
    const now = deps.clock.now().getTime();
    const inserted = await deps.db.all<{
      id: string;
    }>(sql`INSERT INTO feedback (id,user_id,message,image_key,created_at)
 SELECT ${id},${userId},${message},${imageKey},${now}
 WHERE (SELECT COUNT(*) FROM feedback WHERE user_id=${userId} AND created_at>${now - 86400000}) < 10
 AND EXISTS (SELECT 1 FROM user WHERE id=${userId})
 AND NOT EXISTS (SELECT 1 FROM privacy_erasure_lock WHERE user_id=${userId} AND lease_until >= ${now})
 RETURNING id`);
    if (!inserted.length) {
      const [available] = await deps.db.all<{
        id: string;
      }>(sql`SELECT id FROM user WHERE id=${userId}
        AND NOT EXISTS (SELECT 1 FROM privacy_erasure_lock WHERE user_id=${userId} AND lease_until >= ${now})`);
      if (!available)
        throw new DomainError(
          "conflict",
          "Feedback is unavailable during account deletion.",
          "ACCOUNT_ERASING"
        );
      throw new DomainError(
        "rate_limited",
        "You can send up to 10 messages in 24 hours. Please try again later.",
        "FEEDBACK_LIMIT"
      );
    }
  } catch (error) {
    if (imageKey) await deps.bucket.delete(imageKey);
    throw error;
  }
  await recordAuditEvent(deps, deps.requestContext, {
    action: "feedback.sent",
    actor: { kind: "user", userId },
    target: { type: "feedback", id },
    workspaceId: null,
  });
  return { id };
}
