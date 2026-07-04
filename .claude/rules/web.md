---
paths:
  - "apps/web/**"
---

# Web (React 19 + Vite + Jotai) rules

- Function components with hooks only; no class components.
- Client/UI state uses Jotai atoms (`jotai`); keep atoms small and colocated with the
  feature that owns them. Reach for a global store only for genuinely cross-cutting state.
- Vite SPA: this is not Next.js — never introduce `next/*`, server components, or file-based
  routing patterns. Static assets live in `public/` or are imported from `src/assets/`.
- API request/response types are imported from `@chat-app/shared`, not redefined.
- Env vars must be prefixed `VITE_` to reach the client (`import.meta.env.VITE_*`).
