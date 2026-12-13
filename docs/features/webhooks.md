# Outgoing webhooks

::reviewed{date="2026-12-12"}

A workspace owner can subscribe a service to `note.created` and `note.updated`. A delivery contains the workspace ID, event ID, event name, timestamp and note ID. Note titles, bodies and user details stay in the app.

::video{id="webhooks" poster="webhooks" title="Send a test event and redeliver it"}

## Try it in Settings

1. Open **Settings → Webhooks** or choose **Webhooks** under **Connections** on the dashboard. Select **Simulator**, pick events and choose **Add webhook**. The simulator records deliveries without contacting a receiver.
2. For the simulator, select **Done**. For a live receiver, copy the signing key into its secret storage first. Once you close the prompt you can only rotate the key. Rotation immediately changes the signature on subsequent attempts, including retries. Changing the deployment's `BETTER_AUTH_SECRET` also changes all derived keys.
3. Choose **Send test** for a `webhook.test` event with empty data, or trigger an event you selected by creating or editing a note. **Recent deliveries** shows up to 50 deliveries, newest first by creation time. Older deliveries drop out of view even if they are still queued or retrying. Recovery continues in the background. The simulator shows **simulated**. A live receiver should return a 2xx response within eight seconds.
4. Use **Redeliver** to send a completed event again. Its event ID stays the same. To change the subscription, remove the receiver and add it again. Removing it also clears history and stops pending work. A request already in flight can finish.

## Approve a live receiver

Demo mode always uses the simulator, even when live receivers are configured. In your deployment, set `OUTGOING_WEBHOOK_URLS` to up to five comma-separated canonical HTTPS URLs in the environment's vars, for example `https://hooks.example.org/notes`. Owners in **every workspace** can select a configured receiver. Approve only public hosts whose DNS you trust and control, and use paths safe to display. Never put secrets in the URL. The app rejects credentials, queries, fragments, IP addresses, custom ports and local hostnames. It only posts to exact allowlisted addresses and never follows redirects. Removing an address from the list stops live delivery on the next deployment.

## Verify the signature

The receiver gets a JSON POST using [Standard Webhooks](https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md). Decode the base64 part after `whsec_` to get the key. Verify the `v1,` signature with HMAC-SHA256 over `webhook-id.webhook-timestamp.rawBody`, using the actual header values, dots as separators and the original body bytes. Use a Standard Webhooks verifier with a narrow timestamp tolerance. Match the signed workspace ID to the expected subscription and deduplicate by event ID before acting.

```json
{
  "id": "event-id",
  "type": "note.created",
  "workspaceId": "workspace-id",
  "timestamp": "2026-12-12T10:00:00.000Z",
  "data": { "noteId": "note-id" }
}
```

D1 records delivery intents in the same batch as the note change. An hourly job recovers queued intents older than 15 minutes. It continues in pages of 50. Only completed deliveries expire, seven days after delivery, simulation or final failure. Recovery covers both queued and interrupted retries. Failed recovery sends count towards the six-attempt limit. Owners can redeliver failed events. A network error or any non-2xx response retries up to five times with backoff before the [dead-letter queue](../guides/how-to-add-background-jobs.md). The log keeps attempt counts and HTTP status codes. Response bodies are discarded.

Tests and manual redeliveries share a limit of 10 sends per minute per user with invitations and test email.

## API and agents

Owners use `webhooks.list`, `webhooks.test`, `webhooks.redeliver` and `webhooks.remove` through the API or the agent tools `list_webhooks`, `test_webhook`, `redeliver_webhook` and `remove_webhook`. Signing keys stay in the owner's browser. The browser uses `webhooks.create` and `webhooks.rotate` for operations that reveal a new key.

Before deploying to an existing installation, [apply all pending D1 migrations and check the schema](../guides/how-to-setup-d1.md#upgrading-from-the-november-demo). The webhook tables need the completion timestamp used for history retention.
