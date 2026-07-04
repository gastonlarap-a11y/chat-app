# @chat-app/shared

Single source of truth for domain types and contracts shared between `api` and `web`,
defined with Zod. Consumed as raw TypeScript (`main`/`types` point at `src/index.ts`),
so there is no build step.

## Layout
- `src/index.ts` — barrel; re-exports every schema module.
- `src/*.schema.ts` — one Zod schema module per domain area (`auth`, `chat`).

## Rules
- Add a domain contract here (schema + inferred type), export it from `src/index.ts`, then
  import it in api/web as `@chat-app/shared` — never fork a copy in an app.
- Keep this package dependency-light (Zod only); no framework/runtime-specific imports.
