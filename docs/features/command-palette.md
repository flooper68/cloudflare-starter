# Command palette

::reviewed{date="2026-11-08"}

Press ⌘K on a Mac or Ctrl+K on Windows and Linux to open **Search and jump**. Enter at least two characters to find notes by title or body in the active workspace.

## Where to find it

:::screenshot{shot="command-palette" alt="The command palette, searching for settings"}
- Type `set` to see the settings pages available to you.
- Use the arrow keys to highlight a result and press Enter to open it. Escape closes the palette.

:::

## How it works

::flow[⌘K -> Type -> Pages, notes, workspaces, actions -> Enter]{title="Command palette: press the shortcut, type, pick a page, a note, a workspace or an action, press Enter"}

- The pages come from the same list as the sidebar, filtered by your role, mode and plan, so the palette never offers what you cannot open.
- Notes supplies title and body matches. Switching workspaces changes which notes you can search. Other features can add their own search providers.
- Typing is debounced and stale searches are cancelled.

## Turn it on

It is on. To make your feature searchable:

:::prompt{title="Paste this into your coding agent"}
```text
Make Bookmarks searchable from the command palette like Notes: a search use case with
a permission check, a notes.search-style procedure and MCP tool, and an entry in
paletteSearchProviders, with tests. Follow docs/guides/how-to-add-a-feature.md.
```
:::

## Use it

:::tabs
```text title="In the app"
⌘K or Ctrl+K, or Search in the top bar (full screen on phones)
Groups vary by role and workspace mode.
Try “New note”, “Notification settings” or “Send feedback”.
```
```ts title="Add a search"
// Pattern from the Notes search provider. Register the permission, icon
// and item kind before using the same pattern for a new feature.
const notesSearch = {
  id: "notes",
  heading: "Notes",
  kind: "note",
  icon: "notes",
  minQueryLength: 2,
  visible: (ctx) => clientCan(ctx.workspace?.role, "notes.read"),
  search: async (query, { workspaceId, signal }) => {
    const { items } = await trpc.notes.search.query(
      { workspaceId, query, limit: 8 },
      { signal }
    );
    return items.map(({ id, title }) => ({
      id,
      label: title,
      to: `/app/notes/${id}`,
    }));
  },
} satisfies PaletteSearchProvider;
```
```json title="MCP"
{
  "method": "tools/call",
  "params": { "name": "search_notes", "arguments": { "query": "launch" } }
}
```
:::

:::decision{title="Why hiding an entry is only a convenience"}
The palette leaves out what your role cannot do, but the server still checks every action. A hidden entry is never the security boundary.
:::

## Limits

- A search scans the workspace's rows; fine at placeholder size. Large workspaces need a full-text index.
- Analytics records which kind of item was picked, never the query.

## Related

- [Navigation and the command palette](../reference/adding-a-feature.md#navigation-and-the-command-palette)
- [Notes](notes.md)
