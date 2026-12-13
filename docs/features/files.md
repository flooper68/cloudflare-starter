# File storage

::reviewed{date="2026-11-08"}

Let people upload files to their workspace and get them back, through the app or straight to storage with a signed link. Deleted files go to the trash first, and plan limits apply to storage and uploads.

## Where to find it

Open **Developer demos → Upload**. Choose a file under **Through the Worker (binding)** and look for it in the workspace files below. The direct-to-R2 option depends on the feature flag, plan and storage setup.

::shot{id="upload-demo" alt="Upload demo with a Worker upload and a direct R2 upload"}

## How it works

::flow[Upload -> Workspace check -> File storage -> Download for members only]{title="File flow: an upload is checked against the workspace, stored, and only the workspace's members can download it"}

- **Through the app**: the browser sends the file to your app, which checks access on every read. No keys needed, works locally with nothing to set up.
- **Straight to storage**: the app signs a short-lived link and the browser uploads directly. Good for large files; needs an access key and CORS on the bucket.
- Both share one table, one 10 MB limit and one rule: a file belongs to a workspace; everyone else gets "not found".

## Turn it on

Uploads through the app work out of the box. Signed links need storage credentials:

:::settings
- R2_ACCOUNT_ID = none Your Cloudflare account id
- R2_ACCESS_KEY_ID = none An access key limited to the files bucket
- R2_SECRET_ACCESS_KEY = none Its secret
- R2_FILES_BUCKET_NAME = none The bucket's name

:::

:::prompt{title="Paste this into your coding agent"}
```text
Set up signed uploads for develop. Walk me through creating an R2 access key
scoped to the files bucket. I'll enter the four R2_* values with
`bun run setup:secrets --env develop`. Help me configure CORS for the app's origin.
Ask before each change to my account.
```
:::

:::byhand
The six steps (bucket, account id, token, local values, secrets, CORS) are in [Set up storage](../reference/storage.md#presigned-urls).
:::

## Use it

:::tabs
```ts title="Browser upload"
// Call from the signed-in app with the file selected by the user.
// The browser sets the same-origin request headers and multipart boundary.
async function upload(file: File) {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/files", { method: "POST", body });
  if (!response.ok) throw new Error(`Upload failed (${response.status})`);
  return response.json();
}
```
```ts title="API"
const files = await trpc.storage.listFiles.query({});
```
```json title="MCP"
{ "method": "tools/call", "params": { "name": "list_files", "arguments": {} } }
```
:::

:::gotcha{title="A signed download link outlives the trash"}
A link issued before a file was deleted keeps working until it expires (one hour): storage checks only its signature. New links are refused at once.
:::

## Limits

- 10 MB per file; storage and monthly uploads count against the plan.
- Orphaned objects can be reported or removed by a daily check ([storage reconciliation](../reference/trash.md#optional-storage-reconciliation)).

## Related

- [Set up storage](../guides/how-to-setup-r2.md)
- [Export, delete, restore](privacy.md)
- [Plans and usage limits](billing.md)
