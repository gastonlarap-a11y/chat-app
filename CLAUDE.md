# chat-app

Realtime chat app. Monorepo (pnpm workspaces, Node 24, ESM). Run every command from the
target package with `pnpm -F <name> <script>` — there are no root-level task scripts.

- `apps/api` — NestJS 11 (Express) + Prisma 7 (SQL Server) backend.
- `apps/web` — React 19 + Vite + Jotai SPA.
- `packages/shared` — `@chat-app/shared`: Zod schemas / types shared by api and web.

## Rules
- pnpm is the only package manager (v11, `devEngines` pins it). Never use npm/yarn.
- Cross-package contracts (request/response shapes, domain types) live in
  `packages/shared` and are imported as `@chat-app/shared` — never redefine them per app.
- `apps/api/generated/` (Prisma client) is generated; never edit by hand.

## Config maintenance
- If a command documented here fails, a stated convention contradicts the code, or the user
  corrects the same thing twice: propose the exact CLAUDE.md/rules edit in that session.
- New repeated procedure → propose a `.claude/skills/` entry; new language/area convention →
  a `paths:`-scoped rule in `.claude/rules/` — never more always-loaded lines.
- After structural changes (new package, framework migration, tooling swap), re-run
  `/setup-project audit`.
