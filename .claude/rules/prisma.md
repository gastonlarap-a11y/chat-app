---
paths:
  - "apps/api/prisma/**"
  - "apps/api/src/prisma/**"
---

# Prisma 7 (SQL Server) rules

- Schema lives in `apps/api/prisma/schema.prisma`; datasource provider is `sqlserver`,
  connection from `DATABASE_URL` (loaded via `prisma.config.ts` + dotenv).
- Workflow after editing the schema: `pnpm -F api exec prisma generate`, then
  `pnpm -F api exec prisma migrate dev --name <change>` for a schema change.
- The client is generated to `apps/api/src/generated/prisma` (`moduleFormat = "cjs"`) —
  generated output, never edited or committed (git-ignored). Import `PrismaClient` from
  `src/generated/prisma/client`, not from `@prisma/client` paths.
- SQL Server: no Prisma enums (use String + Zod contract in shared); avoid multiple
  cascade paths — relations to `users` are `onDelete: NoAction, onUpdate: NoAction`.
- SQL Server UNIQUE treats multiple NULLs as duplicates: never make a nullable column
  `@unique` — give it a non-null default (e.g. `@default(uuid(7))`) instead.
- Access the DB through the Nest `PrismaModule`/service (DI), not by newing up a client.
