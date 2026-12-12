# Sign-in, passkeys and two-factor

::reviewed{date="2026-11-08"}

Choose sign-in methods for each environment. Users can sign in with email and password, Google or a passkey and add an authenticator app for a second factor.

## What your users see

::shot{id="sign-in" alt="The sign-in page with email, password and a passkey"}

:::screenshot{shot="settings-security" alt="Settings › Security with authenticator setup and the passkey list"}
- **Two-factor**: an authenticator app, with one-time recovery codes
- **Passkeys**: sign in without a password

:::

## How it works

::flow[Sign up -> Verify email -> Sign in -> Second factor -> Your workspace]{title="Account flow: sign up, verify the email, sign in, complete the second factor, land in the workspace"}

- Each sign-in method is switched on per environment; at least one must be on.
- Enrolled users complete a second-factor challenge after signing in, unless their browser has a valid trusted-device grant.
- Security notices about new sign-ins and changes to a password or factor appear in the inbox. They also go by email when sending is configured.

## Turn it on

:::settings
- AUTH_EMAIL_PASSWORD = true (true | false) Email and password sign-in
- AUTH_REQUIRE_EMAIL_VERIFICATION = false (true | false) Ask new users to confirm their address first
- TWO_FACTOR = optional (off | optional | required-for-admins | required) Who must set up an authenticator
- PASSKEYS = on (on | off) Passkey sign-in
- TWO_FACTOR_TRUSTED_DEVICE_DAYS = 0 Days a browser may skip the code (0 to 30)

:::

Google turns on when both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set.

:::prompt{title="Paste this into your coding agent"}
```text
Use the setup-auth skill: set up sign-in for the develop environment with email and
password plus Google, email verification on, two-factor required for admins and
passkeys on. Show me the dry run before you write anything.
```
:::

:::byhand
1. `bun run setup:secrets --env develop` sets `BETTER_AUTH_SECRET` (and Google's keys, if you use it).
2. `bun run setup:auth --env develop --dry-run`, then without `--dry-run`, writes the choices into `apps/web/wrangler.jsonc`.
3. `bun run doctor` checks every environment; deploy.

Details: [Set up sign-in](../guides/how-to-setup-auth.md) and [Account security](../guides/how-to-configure-account-security.md).
:::

## Use it

:::tabs
```text title="In the app"
Settings › Account                name, avatar and verified email change
Settings › Security               password, authenticator, passkeys, linked accounts and sessions
Settings › Appearance & language  theme, time zone and locale
```
```ts title="API"
const status = await trpc.account.security.status.query();
const sessions = await trpc.account.sessions.list.query();
```
```json title="MCP"
{
  "method": "tools/call",
  "params": { "name": "get_security_status", "arguments": {} }
}
```
:::

:::decision{title="Why a passkey still asks for the second factor"}
The passkey library does not require the device to verify the person, so a passkey alone is not treated as two factors. Enrolled people complete their code after a passkey, as after a password.
:::

:::gotcha{title="Changing the production hostname breaks passkeys"}
A passkey belongs to the app's hostname (`APP_URL`). Plan a hostname change: people sign in another way and add a new passkey.
:::

## Limits

- Ten failed code checks lock verification for 15 minutes.
- Sign-up, password sign-in and password reset use per-IP limits and a bot check when Turnstile is enabled ([abuse protection](../guides/how-to-configure-abuse-protection.md)).
- Factor management and admin recovery stay in the browser; agents only read the status.

## Related

- [Workspaces](workspaces.md): who may sign up
- [Let agents use your app](agents.md): agent tokens tied to the browser that allowed them
- [Security headers](../guides/how-to-configure-security-headers.md)
