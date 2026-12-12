import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { rows, seedUser, sequentialIds } from "../../test/fixtures";
import { profileDeps } from "../../test/profile-fixtures";
import { user } from "../accounts";
import { buildErasureHandlers } from "../erasure-catalog";
import { erasureLock } from "../privacy";
import { sendFeedback } from "./send-feedback";

const screenshot = {
  contentType: "image/png",
  base64:
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
} as const;
describe("sendFeedback", () => {
  it("keeps private text out of the audit record, purges the image and cascades on erasure", async () => {
    const deps = profileDeps();
    const person = await seedUser();
    const { id } = await sendFeedback(deps, person.id, {
      message: "private feedback",
      screenshot,
    });
    const key = `users/${person.id}/feedback/${id}`;
    expect(await deps.bucket.head(key)).not.toBeNull();
    const events = await rows(
      "SELECT * FROM audit_events WHERE action='feedback.sent'"
    );
    expect(events).toMatchObject([
      { actor_user_id: person.id, target_id: id, workspace_id: null },
    ]);
    expect(JSON.stringify(events)).not.toContain("private feedback");
    await buildErasureHandlers(deps).eraseUserArtifacts({
      userId: person.id,
      email: person.email,
    });
    expect(await deps.bucket.head(key)).toBeNull();
    await deps.db.delete(user).where(eq(user.id, person.id));
    expect(await rows("SELECT * FROM feedback")).toHaveLength(0);
  });
  it("refuses a concurrent erasure but allows messages after its lease expires", async () => {
    const deps = {
      ...profileDeps(),
      ids: sequentialIds("33333333-0000-4000-8000-"),
    };
    const { id: userId } = await seedUser("Erasing");
    const leaseUntil = deps.clock.now();
    await deps.db
      .insert(erasureLock)
      .values({ id: "global", operationId: "erasure", userId, leaseUntil });
    await expect(
      sendFeedback(deps, userId, { message: "busy", screenshot })
    ).rejects.toMatchObject({ code: "ACCOUNT_ERASING" });
    expect(
      (await deps.bucket.list({ prefix: `users/${userId}/feedback/` })).objects
    ).toHaveLength(0);
    await sendFeedback(
      { ...deps, clock: { now: () => new Date(leaseUntil.getTime() + 1) } },
      userId,
      { message: "resumed" }
    );
  });
  it("enforces ten messages per rolling day, cleaning up a rejected screenshot", async () => {
    const deps = {
      ...profileDeps(),
      ids: sequentialIds("22222222-0000-4000-8000-"),
    };
    const { id } = await seedUser("Limit");
    for (let i = 0; i < 10; i++)
      await sendFeedback(deps, id, { message: "idea" });
    await expect(
      sendFeedback(deps, id, { message: "limit", screenshot })
    ).rejects.toMatchObject({ kind: "rate_limited" });
    expect(
      (await deps.bucket.list({ prefix: `users/${id}/feedback/` })).objects
    ).toHaveLength(0);
    await sendFeedback(
      {
        ...deps,
        clock: { now: () => new Date(deps.clock.now().getTime() + 86400001) },
      },
      id,
      { message: "a new day" }
    );
  });
});
