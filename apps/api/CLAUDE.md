# api

NestJS 11 (Express) backend for the chat app. Prisma 7 ORM, SQL Server datasource.

## Layout
- `src/<feature>/` — one Nest module per feature (`chat`, `messages`, `presence`, `auth`);
  `prisma/` module wraps the Prisma client for DI.
- `src/main.ts` — bootstrap (listens on `PORT`, default 3000).
- `prisma/schema.prisma` — data model; generated client goes to `src/generated/prisma`.
- `test/` — e2e (jest-e2e.json); unit specs are `*.spec.ts` next to their source.

## Commands (run from repo root)
- Dev: `pnpm -F api start:dev`   ·   Build: `pnpm -F api build`
- Test: `pnpm -F api test`   ·   Single: `pnpm -F api test -- -t "<name>"`
- Typecheck: `pnpm -F api typecheck`
- Lint (check): `pnpm -F api lint`   ·   Autofix: `pnpm -F api lint:fix`
- Prisma: `pnpm -F api exec prisma generate` · migrate/seed via root `pnpm run db:migrate|db:seed`

## Rules
- `DATABASE_URL` is read from `apps/api/.env` (never commit it). Datasource is SQL Server.
- Feature logic goes in its module's service; controllers stay thin.
- Never hand-edit `src/generated/prisma`; regenerate after schema changes.
