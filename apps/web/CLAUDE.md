# web

React 19 SPA built with Vite. Client state via Jotai. Talks to the `api` backend and
shares contracts through `@chat-app/shared`.

## Layout (feature-first)
- `src/lib/` — jotai `store` (module-level; socket handlers write to it directly),
  typed fetch `api`, socket.io singleton.
- `src/features/<name>/` — auth, servers, channels, presence, chat, dm: components +
  atoms + tests per feature.
- `src/app/` — layouts (AppLayout rail, HomeLayout DMs, ServerLayout 3-pane).

## Commands (run from repo root)
- Dev: `pnpm -F web dev`   ·   Build: `pnpm -F web build` (runs `tsc -b` then `vite build`)
- Test: `pnpm -F web test` (Vitest, single run)   ·   Watch: `pnpm -F web test:watch`
- Typecheck: `pnpm -F web typecheck`
- Lint: `pnpm -F web lint`   ·   Autofix: `pnpm -F web lint:fix`

## Rules
- This is a Vite SPA, not Next.js — no server components, no app router, no `next/*` APIs.
- Shared request/response types come from `@chat-app/shared`; do not redeclare them here.
- Tests run on Vitest + React Testing Library (happy-dom env, jest-dom matchers). Place a
  component's test beside it as `*.test.tsx`; globals (`describe`/`it`/`expect`) are enabled.
- Presence is high-frequency: per-user `presenceAtomFamily`, stable id lists, and
  `selectAtom`-guarded sections. Never subscribe a list container to per-user status —
  the render-isolation test in `features/presence/member-list.test.tsx` enforces this.
