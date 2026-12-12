# Notifications

::reviewed{date="2026-11-08"}

The inbox brings together account and workspace updates. Choose which updates also arrive by email, either immediately or in a daily digest. Security notices stay enabled.

## Where to find it

Open the bell in the app header for recent updates. Choose **View all** for the full inbox, or select **Notifications** under **Account and support** on the dashboard.

::shot{id="notifications" alt="Inbox with Unread and Archived views, Mark all read and Notification settings"}

Choose **Notification settings** in the inbox or **Settings** inside the bell menu. Change a channel or email frequency to save it immediately. Select **Back to inbox** to return.

::shot{id="notification-preferences" alt="Notification preferences per type and channel"}

## How it works

::flow[Something happens -> Notify -> Inbox -> Email now or in the digest]{title="Notification flow: a feature notifies, a job writes the inbox entry, and email goes out at once or in the daily digest"}

- A feature calls `notify` with a type and recipients; a background job does the rest, so the action never waits for email.
- The person's preferences decide the channels; email goes out at once or in a digest at 08:00 UTC.
- Security notices include new sign-ins, password or factor changes and completed exports. They appear in the app and use immediate email delivery when a sender is configured.

## Turn it on

It is on. Email needs a sender ([Jobs and email](jobs-and-email.md)); without one, notifications still reach the inbox.

:::prompt{title="Paste this into your coding agent"}
```text
Add a notification type "notes.comment-added" that tells a note's author when someone
comments, in the app and by email by default. Follow docs/guides/how-to-send-notifications.md
and add it to the notification catalog with tests.
```
:::

## Use it

:::tabs
```text title="In the app"
Bell                              unread count and recent entries
Bell › View all                   read and archive updates
Bell › Settings                   choose channels and email frequency
Bell › View all › Notification settings   the same controls from the inbox
```
```ts title="API"
const inbox = await trpc.notifications.list.query({});
```
```json title="MCP"
{
  "method": "tools/call",
  "params": { "name": "list_notifications", "arguments": {} }
}
```
:::

:::decision{title="Why notifications go through a job"}
The queue handles sending and retries after the action completes. A completed [idempotency key](../reference/background-jobs.md#idempotency) helps prevent duplicate sends. Interrupted deliveries can still repeat.
:::

:::gotcha{title="The actor is not notified"}
`notify` drops the person who acted from the recipients, except for security notices, where they are exactly who to warn.
:::

## Limits

- Read or archived entries stay for 90 days. Unread entries stay for a year.
- A digest lists up to 90 entries.

## Related

- [Send notifications](../guides/how-to-send-notifications.md): add a type, digest timing, retention
- [Jobs and email](jobs-and-email.md)
- [Sign-in and two-factor](accounts.md): the security notices
