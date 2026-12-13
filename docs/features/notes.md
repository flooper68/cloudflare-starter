# Notes: the feature to copy

::reviewed{date="2026-11-08"}

Notes is a small, real feature wired end to end: screens, an API, agent tools, permissions, limits, the trash and the audit log. Use it as a working example for your own product. The starter’s API keys and outgoing webhooks also use Notes.

## Where to find it

Choose **New note** on the dashboard or open **Workspace → Notes** in the sidebar. The **Example** badge marks this as a feature you can adapt. Notes and comments are saved in the current workspace.

:::screenshot{shot="notes" alt="Workspace notes with the New note action and a title search"}
- **New note** opens the editor. Enter a title and select **Create note**.
- **Search notes** filters titles. Choose **Load more** for the next 50 results. Scripts and agents pass the returned `nextCursor` as `cursor` with the same filters until it is null. Open the **command palette** with ⌘K or Ctrl+K to search both titles and bodies.

:::

:::screenshot{shot="note-detail" alt="A note with its comment"}
- **Edit** the title or body and save your changes.
- **Move to trash** lets you restore the note for 30 days unless an owner permanently deletes it sooner.
- Add a comment to discuss the note with other workspace members.

:::

## How it works

::flow[Screen -> Typed API -> Use case -> Database]{title="One feature, four layers: the screen calls the typed API, which runs a use case against the database"}

- Use cases check the member’s permissions. Creating a note checks the workspace limit, and changes produce audit events.
- Each procedure has an agent tool, so an agent can do what the screen does.
- Deleting moves a note to the trash; billing counts only live notes.

## Turn it on

It is on. To build your own feature on the same pattern:

:::prompt{title="Paste this into your coding agent"}
```text
Add a "Bookmarks" feature modelled on Notes: table, use cases with permissions and audit,
tRPC procedures, MCP tools, a list and detail screen, trash support and tests.
Follow docs/guides/how-to-add-a-feature.md.
```
:::

## Use it

:::tabs
```text title="In the app"
Notes             filter by title, create, edit, comment or move to trash
Command palette   enter at least two characters from the title or body
```
```ts title="API"
const notes = await trpc.notes.list.query({});
await trpc.notes.create.mutate({
  title: "Renew domain",
  body: "Expires on the 30th.",
});
```
```json title="MCP"
{
  "method": "tools/call",
  "params": {
    "name": "create_note",
    "arguments": { "title": "Renew domain", "body": "Expires on the 30th." }
  }
}
```
:::

:::decision{title="Why a placeholder ships at all"}
A working example shows every rule the architecture tests check (audit, privacy, trash, rate limits, agent tools) in one place. Reading it is faster than reading the rules.
:::

## Limits

- Free plan: 50 notes; Pro: unlimited (examples in the catalog).
- Remove it when your feature is in: [removing Notes](../reference/adding-a-feature.md#removing-notes-from-a-project).

## Related

- [Give a script scoped access to Notes](../guides/how-to-use-api-keys.md)
- [Subscribe to note creation and updates](webhooks.md)
- [Add a feature](../guides/how-to-add-a-feature.md)
- [Command palette](command-palette.md)
- [Privacy and data](privacy.md): the trash
