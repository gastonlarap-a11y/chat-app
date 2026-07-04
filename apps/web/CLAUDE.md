# web

React 19 SPA built with Vite. Client state via Jotai. Talks to the `api` backend and
shares contracts through `@chat-app/shared`.

## Layout
- `src/main.tsx` — app entry (mounts `<App/>` into `index.html`).
- `src/` — components, atoms, styles.

## Commands (run from repo root)
- Dev: `pnpm -F web dev`   ·   Build: `pnpm -F web build` (runs `tsc -b` then `vite build`)
- Lint: `pnpm -F web lint`

## Rules
- This is a Vite SPA, not Next.js — no server components, no app router, no `next/*` APIs.
- Shared request/response types come from `@chat-app/shared`; do not redeclare them here.
- No test runner is configured yet (Vitest pending). Propose adding it before writing the
  first component test — do not assume Jest.
