# Reference replacement · Bookmarks

A brief for a fresh product generated with the SaaS preset follows.

> Replace Notes with Bookmarks. Members can save, search, edit and trash links in their workspace. Only owners may purge. Each bookmark needs a title and an HTTP or HTTPS URL. Allow an optional description and tags, up to 100 live bookmarks on Free and unlimited on Pro. Support agents, scoped scripts and simulated webhooks.

Write down the equivalent contract in the plan. Adapt it to the request.

```yaml
mode: replace
replaces: notes
resource: bookmark
collection: bookmarks
scope: workspace
fields:
  title: { type: string, required: true, maxLength: 200 }
  url: { type: url, protocols: [http, https], required: true }
  description: { type: text, maxLength: 2000 }
  tags: { type: string[], maxItems: 10 }
actions:
  member: [list, search, get, create, update, trash, restore]
  owner: [purge]
limits: { free: 100, pro: unlimited }
agentPrompts:
  - [list_bookmarks, "Show my recent bookmarks."]
  - [search_bookmarks, "Find links tagged research."]
events: [bookmark.created, bookmark.updated]
activation: bookmarks.create
```

Generate the feature with the current Notes implementation open as a reference. Start with a separate bookmarks table. Keep URL and description distinct. A field rule can use `z.url({ protocol: /^https?$/ }).max(2048)`. Add a test for a non-web scheme. Trim, deduplicate and bound tags. Search title, URL, description and tags in the current workspace. Show the hostname, open links with a readable label, and never fetch submitted URLs automatically.

| Existing integration        | Expected result                                                                                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Notes permissions and trash | bookmarks.read, bookmarks.write, bookmarks.delete and owner-only permanent purge                                                                                 |
| Notes limit and usage       | Count live bookmarks and recheck availability on restore                                                                                                         |
| notesRouter and MCP_TOOLS   | bookmarks.list, search, get, create, update and delete with list_bookmarks, search_bookmarks, get_bookmark, create_bookmark, update_bookmark and delete_bookmark |
| Key allowlist               | bookmarks.read grants list/search/get. A separate write scope adds create/update only.                                                                           |
| Webhook producers           | Send bookmarkId and event metadata. Leave URL, title and tags out.                                                                                               |
| Dashboard and local preview | Save bookmark, recent bookmarks, first personally saved bookmark, and a local list_bookmarks read                                                                |
| Browser                     | /app/bookmarks, detail, search, empty state, validation and retry, undo, Try with AI                                                                             |

Run the following acceptance scenario on a disposable migrated database. Create “Cloudflare docs” with https://developers.cloudflare.com/ and tag research in the browser. Confirm a teammate finds it by tag, an agent lists it, and an authorized script reads it. Confirm the simulator receives the event. Move it to trash, check that it disappears from search, restore it, and verify another workspace never sees it. Exercise the limit with a small override. Export the account and check the new fields. Search both menus, the palette, prompts and onboarding for Notes references.
