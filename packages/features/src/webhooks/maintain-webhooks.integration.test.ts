import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import {
  fixedClock,
  seedUser,
  seedWorkspace,
  testApp,
  useCaseDeps,
} from "../../test/fixtures";
import { configureWebhook } from "./configure-webhook";
import { maintainWebhooksJob, SIMULATOR } from "./domain";
import { listWebhooks } from "./list-webhooks";
import { maintainWebhooks } from "./maintain-webhooks";
import { sendWebhook } from "./send-webhook";

it("webhooks.maintain retries stalled jobs by the original id and deletes expired history", async () => {
  const owner = await seedWorkspace((await seedUser("Hook Recovery")).id);
  const deps = {
    ...useCaseDeps(),
    config: { OUTGOING_WEBHOOK_URLS: [], BETTER_AUTH_SECRET: testApp.secret },
  };
  const { id: endpointId } = await configureWebhook(deps, owner, {
    kind: "create",
    input: { url: SIMULATOR, events: ["note.created"] },
  });
  await sendWebhook(deps, owner, { endpointId });
  await maintainWebhooks(
    { ...deps, clock: fixedClock("2026-10-28T13:00:00.000Z") },
    deps.requestContext
  );
  expect(deps.jobQueue.sent).toHaveLength(2);
  expect(deps.jobQueue.sent[0]?.envelope.data).toEqual(
    deps.jobQueue.sent[1]?.envelope.data
  );
  await env.DB.prepare(
    "UPDATE webhook_deliveries SET status='simulated' WHERE endpoint_id=?"
  )
    .bind(endpointId)
    .run();
  await maintainWebhooks(
    { ...deps, clock: fixedClock("2026-11-06T12:00:00.000Z") },
    deps.requestContext
  );
  expect((await listWebhooks(deps, owner)).deliveries).toEqual([]);
});

it("continues past 50 stalled intents, including ones older than history retention", async () => {
  const owner = await seedWorkspace((await seedUser("Large outbox")).id);
  const deps = {
    ...useCaseDeps(),
    config: { OUTGOING_WEBHOOK_URLS: [], BETTER_AUTH_SECRET: testApp.secret },
  };
  const { id } = await configureWebhook(deps, owner, {
    kind: "create",
    input: { url: SIMULATOR, events: ["note.created"] },
  });
  await env.DB.prepare(
    "WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<51) INSERT INTO webhook_deliveries(id,workspace_id,endpoint_id,event_id,event,created_at,occurred_at) SELECT printf('d%02d',i),?,?,'e'||i,'note.created',1,1 FROM seq"
  )
    .bind(owner.workspaceId, id)
    .run();
  await maintainWebhooks(deps, deps.requestContext);
  const next = deps.jobQueue.sent.at(-1)?.envelope;
  expect(next?.type).toBe("webhooks.maintain");
  const parsed = maintainWebhooksJob.payload.safeParse(next?.data);
  if (!parsed.success) throw parsed.error;
  await maintainWebhooks(deps, deps.requestContext, parsed.data);
  expect(deps.jobQueue.sent).toHaveLength(52);
  expect(deps.jobQueue.sent.at(-1)?.envelope.data).toMatchObject({
    deliveryId: "d51",
  });
  // Finish this fixture so the next maintenance sweep sees its own backlog.
  await env.DB.prepare(
    "UPDATE webhook_deliveries SET status='simulated' WHERE endpoint_id=?"
  )
    .bind(id)
    .run();
});

it("repairs interrupted retries and stops after persistent queue failures", async () => {
  const owner = await seedWorkspace((await seedUser("Hook failures")).id);
  const deps = {
    ...useCaseDeps(),
    config: { OUTGOING_WEBHOOK_URLS: [], BETTER_AUTH_SECRET: testApp.secret },
  };
  const { id: endpointId } = await configureWebhook(deps, owner, {
    kind: "create",
    input: { url: SIMULATOR, events: ["note.created"] },
  });
  const { id } = await sendWebhook(deps, owner, { endpointId });
  await env.DB.prepare(
    "UPDATE webhook_deliveries SET status='retrying', attempts=1 WHERE id=?"
  )
    .bind(id)
    .run();
  const later = { ...deps, clock: fixedClock("2026-11-06T13:00:00.000Z") };
  await maintainWebhooks(later, deps.requestContext);
  expect(deps.jobQueue.sent.at(-1)?.envelope.data).toMatchObject({
    deliveryId: id,
  });
  const jobQueue = {
    send: async () => {
      throw new Error("queue down");
    },
  };
  for (let i = 0; i < 6; i++)
    await maintainWebhooks({ ...later, jobQueue }, deps.requestContext);
  expect((await listWebhooks(deps, owner)).deliveries[0]).toMatchObject({
    attempts: 6,
    status: "failed",
  });
  // An old intent that failed today remains visible for a week after failure.
  await maintainWebhooks(
    { ...deps, clock: fixedClock("2026-11-06T14:00:00.000Z") },
    deps.requestContext
  );
  expect((await listWebhooks(deps, owner)).deliveries[0]?.id).toBe(id);
  await maintainWebhooks(
    { ...deps, clock: fixedClock("2026-11-13T14:00:00.000Z") },
    deps.requestContext
  );
  expect((await listWebhooks(deps, owner)).deliveries).toHaveLength(0);
});
