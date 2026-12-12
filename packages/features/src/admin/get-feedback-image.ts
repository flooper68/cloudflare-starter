import { eq } from "drizzle-orm";
import type { Database } from "../database";
import { feedback } from "../feedback";
import { DomainError, profileImageType } from "../kernel";
import type { AdminActor } from "./domain";

/** Resolve the immutable object from its record. Never accept a key or issue a public URL. */
export async function getFeedbackImage(
  deps: { db: Database; bucket: R2Bucket },
  _admin: AdminActor,
  id: string
) {
  const [row] = await deps.db
    .select({ key: feedback.imageKey })
    .from(feedback)
    .where(eq(feedback.id, id));
  const image = row?.key ? await deps.bucket.get(row.key) : null;
  if (!image)
    throw new DomainError(
      "not_found",
      "Screenshot unavailable",
      "FEEDBACK_IMAGE_MISSING"
    );
  const bytes = new Uint8Array(await image.arrayBuffer());
  const contentType = profileImageType(
    bytes,
    image.httpMetadata?.contentType ?? ""
  );
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { url: `data:${contentType};base64,${btoa(binary)}` };
}
