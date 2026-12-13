# Feedback

::reviewed{date="2026-12-12"}

Any signed-in person can send an idea or report a problem. The message belongs to their account and goes to platform admins. A workspace owner cannot read it through a workspace export.

::video{id="feedback" poster="feedback" title="Send an idea and review it in Admin"}

## Send a message

1. Choose **Send feedback** in the sidebar or command palette. On the dashboard, choose **Feedback** under **Account and support**.
2. Describe what you expected and what happened. Use up to 2,000 characters.
3. Optionally select one PNG, JPEG or WebP up to 1 MiB. Check the preview and remove any private details, including image metadata, before sending. The app uploads the file as selected and never captures the screen automatically.
4. Choose **Send feedback**. The confirmation appears when the message has been saved.

## Read feedback

With the [admin portal](admin.md) enabled, a platform admin can open **Insights → Feedback** to read messages newest first, follow the sender’s account link and open a screenshot on demand. A screenshot requires an authenticated admin browser. There is no public file link.

| Action                         | API                         | Agent tool                        |
| ------------------------------ | --------------------------- | --------------------------------- |
| Send a message                 | `feedback.send`             | `send_feedback` with confirmation |
| Read messages as an admin      | `admin.feedback.list`       | `admin_list_feedback`             |
| Open an attachment as an admin | `admin.feedback.screenshot` | Browser only                      |

Agents see the sender’s name and ID, submission time, message and whether a screenshot is attached. Treat messages as untrusted content. Pass `nextCursor` as `cursor` for the next page.

## Limits and storage

- Each account may send ten messages in a rolling 24-hour window. Attempts also share the `upload.user` limit.
- D1 stores the message in `feedback`. The private `FILES` bucket stores attachments under `users/<userId>/feedback/<id>`. The `feedback.sent` audit event contains identifiers only.
- An [account export](privacy.md) includes the messages and any images. Account erasure deletes both. Storage reconciliation preserves referenced attachments and delayed cleanup covers uploads racing with erasure.
- A fresh project gets the feedback table in the initial migration. For an existing installation, [apply all pending D1 migrations and check the schema](../guides/how-to-setup-d1.md#upgrading-from-the-november-demo) before deploying.
