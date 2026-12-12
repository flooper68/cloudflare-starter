# What it costs

::reviewed{date="2026-12-12"}

The starter targets the **$5/month Workers Paid plan**. The account shares allowances across projects. Requests, CPU time, data operations and storage are metered separately. A low request count alone does not guarantee a $5 bill.

<!-- generated:costs -->

| What                  | Included every month              | Above that                                   |
| --------------------- | --------------------------------- | -------------------------------------------- |
| App, API and agents   | 10M requests                      | then $0.30 / million requests                |
| Worker CPU            | 30M CPU ms                        | then $0.02 / million CPU ms                  |
| Database              | 5 GB · 25B row reads · 50M writes | then $1 / million writes                     |
| File storage          | 10 GB · free egress               | then $0.015 / GB-month                       |
| Queue operations      | 1M queue ops                      | then $0.40 / million                         |
| Email                 | 3,000 emails                      | then $0.35 / 1,000                           |
| Analytics and metrics | 10M data points                   | not billed yet                               |
| Logs and traces       | 50 GB in · 10 GB-month stored     | then $0.25 / GB in · $0.10 / GB-month stored |
| Bot checks            | Unlimited challenges              | up to 20 widgets on Free                     |

Selected Cloudflare rates checked 12 December 2026. Domain registration and additional usage cost extra.

<!-- /generated:costs -->

## What changes your bill

- **Requests and CPU time.** Static assets are free. Dynamic requests and CPU time have separate allowances. See [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/).
- **Database and files.** [D1](https://developers.cloudflare.com/d1/platform/pricing/) measures rows read and written, and bills additional storage separately. [R2 Standard](https://developers.cloudflare.com/r2/pricing/) has separate allowances for storage and operations. Free egress does not cover storage operations.
- **Background jobs.** A small message that is written, read and deleted uses three [Queue operations](https://developers.cloudflare.com/queues/platform/pricing/). Retries add operations. Running the [Containers demo](https://developers.cloudflare.com/containers/pricing/) can also use compute, memory, disk and network allowances.
- **Email.** Count invitations, account messages and digests against [Email Service pricing](https://developers.cloudflare.com/email-service/platform/pricing/). Messages sent to verified destination addresses are free.
- **Observability.** [Logs and traces](https://developers.cloudflare.com/observability/pricing/) share ingestion and storage allowances. With seven days of retention, 45 GB ingested steadily over 30 days uses about 10.5 GB-month of storage. That exceeds the storage allowance even though ingestion is within the plan. [Workers Analytics Engine](https://developers.cloudflare.com/analytics/analytics-engine/pricing/) publishes rates in advance of billing.
- **Bot checks.** [Turnstile Free](https://developers.cloudflare.com/turnstile/plans/) supports unlimited challenges with up to 20 widgets.

The landing page and this table share `RECEIPT` in `apps/web/src/landing/content.ts`. After changing the rates, run `bun run docs:reference` from the repository root.
