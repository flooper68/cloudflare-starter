# Background jobs, schedules and email

::reviewed{date="2026-11-08"}

Queue email, data exports and trial updates so people can keep working. Jobs retry automatically and may run more than once. Keep each handler safe to repeat.

## Where to find it

Open **Developer demos → Queue**, enter a name and choose **Queue hello**. The local server log shows the background worker processing the message.

::shot{id="queue-demo" alt="Queue demo with a name field and Queue hello button"}

Open **Developer demos → Email** and choose **Send test email**. The local server logs the message. A configured deployment sends it to your signed-in address.

::shot{id="email-demo" alt="Email demo with a Send test email button"}

## How it works

::flow[Action or schedule -> Job queue -> Job runs -> Retry, then dead-letter]{title="Job flow: an action or a schedule enqueues a job, it runs, a failure retries and, after the last try, lands in the dead-letter queue"}

- A job is typed: a name, a checked payload and a handler. The only way onto the queue is `enqueueJob`.
- A [completed idempotency key](../reference/background-jobs.md#idempotency) suppresses repeat deliveries for seven days. A worker can stop after sending an email but before recording completion. If the recipient service accepts an idempotency key, pass it the same key on every attempt.
- A job that exhausts its retries moves to a dead-letter queue for replay. Check the queue’s retention period before relying on an old message.
- Schedules are one catalog; a test checks it against the deployed config.
- Email goes through one port: the Cloudflare binding when deployed, a simulation locally.

## Turn it on

Jobs and schedules are on. Email needs a sender address on a domain you own when deployed:

:::settings
- EMAIL_FROM = none The sender address; blank turns email off
- EMAIL_FROM_NAME = none The sender's display name

:::

:::prompt{title="Paste this into your coding agent"}
```text
Use the setup-email skill to send email from production as noreply@<my domain>:
onboard the sender domain, set EMAIL_FROM, and send a test mail to me.
```
:::

:::byhand
1. Replace the example domain and address with your own. Preview the changes with `bun run setup:email --domain example.com --from noreply@example.com --env production --dry-run`. Review the plan, then repeat without `--dry-run` to enable sending and set `EMAIL_FROM`.
2. Deploy, then send a test from `/app/email-demo`.

Locally there is nothing to do: mail is logged by the dev server and saved under `apps/web/.wrangler/tmp/email/`.
:::

## Use it

:::tabs
```ts title="Add a job"
export const sendWelcomeJob = defineJob({
  type: "accounts.send-welcome",
  payload: z.object({ userId: z.string() }),
  backoff: { initialDelaySeconds: 30, maxDelaySeconds: 3600, jitter: "full" },
  idempotencyKey: (payload) => payload.userId,
});
// Register the handler in job-catalog.ts, then from a use case:
await enqueueJob(deps, sendWelcomeJob, { userId }, { context });
```
```bash title="curl"
# Run a schedule locally (dev server running)
curl "http://localhost:4321/cdn-cgi/local/scheduled?cron=17+3+*+*+*"
```
```json title="MCP"
{
  "method": "tools/call",
  "params": { "name": "send_test_email", "arguments": {} }
}
```
:::

:::decision{title="Jobs or Workflows"}
Jobs fit short steps (seconds) with retries. A long, multi-step process that must resume after each step is a Workflow ([jobs or Workflows](../reference/background-jobs.md#jobs-or-workflows)).
:::

:::gotcha{title="A job that isn't in the catalog is dropped"}
Register the handler in `packages/features/src/job-catalog.ts`; an unknown job is acknowledged and reported, not retried.
:::

## Limits

- Email: about 3,000 mails a month are included in the Workers Paid plan.
- A job attempt must fit the queue consumer's time limits.

## Related

- [Add background jobs](../guides/how-to-add-background-jobs.md)
- [Set up email](../guides/how-to-setup-email.md)
- [Notifications](notifications.md)
