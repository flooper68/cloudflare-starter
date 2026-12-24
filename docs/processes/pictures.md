# Pictures in pull requests

How a visible change is shown. Use when a change can be seen in an app, a site, the docs or a component library. Shared page: change it in the [Cloudflare Starter](https://github.com/flooper68/cloudflare-starter/blob/main/docs/processes/pictures.md) first.

## What to capture

- Each changed screen and state (empty, loading, error, filled), in light and dark when the app has both, and at desktop and phone width where the layout differs.
- Before and after for a change to something that exists; only after for something new.
- A short recording only when still pictures cannot show the flow.

Take them from the running app, not only from a component story.

## Invented data only

Pictures show seed data, fixtures or invented examples. Never real people, customers, organizations, addresses, machine names, tokens or production content, also in a private repository. **Look at every picture before you upload it**, for real data and for layout mistakes.

## Uploading

Pictures never go into a code branch.

- **In a browser:** drag the files into the description on GitHub.
- **From a terminal or an agent:** the `pr-pictures` skill puts them on the separate branch `pr-evidence` under `pr-<number>/` and prints their addresses:

  ```bash
  .claude/skills/pr-pictures/push.sh <pull request number> <picture>...
  ```

A picture may be at most 300 KB. Drag recordings into the description instead. In a private repository the pictures show only to people who can open it.
