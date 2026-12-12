# @cloudflare-starter/ui

The component library, in Linear's visual language: dark-first, dense, keyboard-first,
themed entirely by CSS variables. Browse it in Storybook (`bun run storybook`, or
`<APP_URL>/_storybook/` in any deployed environment).

```ts
import "@cloudflare-starter/ui/globals.css"; // once, in the app's root layout
import {
  Button,
  Dialog,
  DataTable,
  Toaster,
  toast,
} from "@cloudflare-starter/ui";
```

## Layout

```
src/
├── brand/        brand.tsx (name, logo) + brand.css (accent, fonts, radius): edit per project
├── styles/       tokens.css (neutrals, status, elevation; dark + light) + theme.css (Tailwind names)
│                 + prose.css (Shiki code colours per theme)
├── lib/          cn() and shared class recipes (controls, menus, overlays, focus)
├── components/   one component per file, stories next to it; patterns/ for app-level pieces
│                 (site group: DocsNav, TableOfContents, Prose, ReleaseNotes, Hero, FeatureGrid for the public pages)
├── exports/      barrels per group, re-exported by index.ts
└── stories/      foundations (brand, colours, type, elevation) and the intro page
```

- Theming and branding: [docs/guides/how-to-define-branding.md](../../docs/guides/how-to-define-branding.md)
- Rules for components and stories: [CONVENTIONS.md](CONVENTIONS.md)
- Storybook: [docs/guides/how-to-use-storybook.md](../../docs/guides/how-to-use-storybook.md)

Built on Radix primitives (`radix-ui`), `cmdk`, `sonner`, `@tanstack/react-table`,
`react-day-picker`, `@dnd-kit` and `lucide-react` icons. This package targets the browser;
server code belongs in [`packages/features`](../features/README.md).

## Islands wait for hydration

A React component that an Astro page server-renders and hydrates (`client:load`,
`client:idle`, `client:visible`) shows its buttons before React can handle them; a click in
that window used to do nothing. Export such an island through `hydrationGated`
(`src/lib/hydration.tsx`): inside it, `Button`, `IconButton`, `Input` and `Checkbox` render
`disabled` with `aria-busy` until React has hydrated, and dim only after 400 ms, so a fast load does
not flicker. A disabled submit button also blocks the browser's own submission of the form
(Enter in a field), which would put the fields in the URL. Outside a gate nothing changes:
static React markup driven by a plain script and `client:only` renders (the app SPA) keep
their controls enabled. `test/architecture/hydration-gate.test.ts` fails when an island
is not gated.

```tsx
function SignInFormView(props: SignInFormProps) {
  /* … */
}
export const SignInForm = hydrationGated(SignInFormView);
```
