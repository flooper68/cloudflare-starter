# Account and workspace settings

::reviewed{date="2026-12-12"}

People manage their profile, appearance, security, connected agents, privacy and their workspace in Settings. Use this guide to find a setting or add a settings section. What people see: [Sign-in, passkeys and two-factor](../features/accounts.md) and [Workspaces](../features/workspaces.md).

::shot{id="settings-account" alt="Settings › Account: profile, avatar and email"}

| Section               | What people do there                                                        |
| --------------------- | --------------------------------------------------------------------------- |
| Account               | Name, avatar, a verified email change                                       |
| Appearance & language | Theme, time zone and language                                               |
| Security              | Password, Google link, sessions, authenticator, recovery codes and passkeys |
| Connected agents      | See every agent they allowed and disconnect one                             |
| Privacy               | Export their data (owners: the workspace's), delete their account           |
| Workspace (owners)    | Name, logo, delete a shared workspace after typing its name                 |

Open **Settings** above the profile menu. The sidebar now lists settings for your account and workspace. On a phone, use the menu button at the top left to switch sections. Select **Dashboard** to return to the workspace tools. The bell opens your inbox and notification preferences.

The sun or moon in either top bar changes your saved theme. Choose **System** in **Appearance & language** to follow your device. Changes also apply to other open app and admin tabs for the same account.

::shot{id="settings-appearance" alt="Theme, time zone and language preferences"}

Upload an avatar or a logo to apply it immediately. Use **Save profile** or **Save workspace** to save a changed name.

Workspace owners using their own account can also manage [API keys](how-to-use-api-keys.md) and [outgoing webhooks](../features/webhooks.md).

## Add a settings section

:::steps
1. **Add the page** and its route under `apps/web/src/components/settings/`.
2. **Add an entry** to `settingsSections` in `apps/web/src/components/settings/sections.ts`: its group (account or workspace), label, palette keywords and who sees it. The settings menu, the top bar and the command palette read it.
3. **Expose its procedures as tools** and record audit events for its changes.
   :::

:::prompt{title="Paste this into your coding agent"}
```text
Add a "<name>" section to Settings for <what it does>: page, route, settingsSections entry,
procedures with MCP tools and audit events, and tests. Follow docs/guides/how-to-use-settings.md.
```
:::

:::gotcha{title="Images are checked by their bytes"}
Avatars and logos stream through a 1 MB cap and must be PNG, JPEG or WebP by signature; SVG is refused.
:::

:::decision{title="Credentials never reach the screen or an agent"}
Session lists show opaque ids and devices, never tokens. Disconnecting an agent, signing out a session and deleting a workspace are destructive tools: agents ask first.
:::

## Reference

Authentication and session credentials, images and storage, APIs and agent tools, and verification: [Settings pages reference](../reference/settings-pages.md).
