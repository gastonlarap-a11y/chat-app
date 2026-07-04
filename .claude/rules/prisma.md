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
- The client is generated to `apps/api/generated/prisma` — generated output, never edited
  or committed (git-ignored). Import it from there, not from `@prisma/client` paths.
- Access the DB through the Nest `PrismaModule`/service (DI), not by newing up a client.
