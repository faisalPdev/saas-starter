# Adding a feature

The `projects` module is the reference implementation: copy its shape. This walkthrough adds a user-owned **notes** resource end to end.

## 1. Contract (`packages/shared`)

`packages/shared/src/notes.ts`:

```ts
import { z } from "zod";
import { paginationQuerySchema } from "./common";

export const noteSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  body: z.string(),
  createdAt: z.iso.datetime(),
});
export const createNoteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().max(10_000).default(""),
});
export const listNotesQuerySchema = paginationQuerySchema;

export type Note = z.infer<typeof noteSchema>;
export type CreateNoteInput = z.input<typeof createNoteSchema>;
```

Export it from `packages/shared/src/index.ts`. The same schemas validate the API request and the React form.

## 2. Table, RLS and grants

`apps/api/src/infrastructure/database/schema/notes.ts`, modelled on `projects.ts`:

```ts
export const notes = pgTable(
  "notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .default(sql`auth.uid()`)
      .references(() => profiles.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("notes_owner_created_idx").on(t.ownerId, t.createdAt.desc()),
    pgPolicy("notes_select_own", { for: "select", to: authenticatedRole, using: sql`${t.ownerId} = ${authUid}` }),
    pgPolicy("notes_insert_own", { for: "insert", to: authenticatedRole, withCheck: sql`${t.ownerId} = ${authUid}` }),
    pgPolicy("notes_delete_own", { for: "delete", to: authenticatedRole, using: sql`${t.ownerId} = ${authUid}` }),
  ],
).enableRLS();
```

Export it from `schema/index.ts`, add relations in `relations.ts` if needed, then:

```bash
pnpm db:generate                                            # table + policies
pnpm --filter @saas/api db:generate:custom --name notes_grants
```

Fill the custom migration with the grants. **Supabase grants everything to `anon` and `authenticated` by default; always revoke and re-grant the minimum:**

```sql
revoke all on table public.notes from anon, authenticated;
grant select, insert, delete on table public.notes to authenticated;
-- column-level when only some fields are editable:
-- grant update (title, body) on table public.notes to authenticated;
```

```bash
pnpm db:verify     # schema and migrations in sync; all migrations apply on a fresh database
pnpm db:migrate    # your dev database
```

## 3. API module (`apps/api/src/modules/notes`)

- `notes.schema.ts`: name the shared schemas as OpenAPI components (`noteSchema.openapi("Note")`, `dataEnvelope`, `listEnvelope`).
- `notes.repository.ts`: Drizzle queries taking a `Executor` (`tx`). Always filter by owner as well as relying on RLS.
- `notes.service.ts`: receives `{ db, auth, … }`, wraps user-scoped work in `withRls(ctx.db, ctx.auth.claims, (tx) => …)`, maps rows to the contract, throws `AppError.notFound("Note")` etc.
- `notes.routes.ts`:

  ```ts
  const router = createRouter();
  router.use(authenticate);                 // + requireRole("admin") for admin-only modules
  export const notesRoutes = router
    .openapi(listRoute, async (c) => c.json(await service.list(c.var, c.req.valid("query")), 200))
    .openapi(createRoute_, async (c) => c.json({ data: await service.create(c.var, c.req.valid("json")) }, 201));
  ```

  Keep `router.use(...)` on its own statement and chain `.openapi(...)`: this keeps the RPC types.
- `index.ts`: `export { notesRoutes } from "./notes.routes";`

Mount it in `src/app.ts` inside the chain: `.route(\`${API_PREFIX}/notes\`, notesRoutes)`. It appears in `/api/v1/openapi.json` and the typed client automatically.

## 4. Tests (`tests/integration/notes.test.ts`)

Copy `projects.test.ts`. Cover at least: 401 without a token, validation errors (400 with field errors), happy path, and **another user cannot read or delete your note (404)**. Add SQL-level RLS checks to `rls.test.ts` for the new table. Run `pnpm test`.

## 5. Frontend (`apps/web/src/modules/notes`)

- `api.ts`: TanStack Query hooks over the typed client (`api.api.v1.notes.$get(...)`, `unwrap`), query keys, invalidation on success. Copy `modules/projects/api.ts`.
- `pages/notes-page.tsx`: `PageHeader`, `SearchInput`, `DataTable`, `Pagination`, `EmptyState`/`ErrorState`, list state via `useListParams`.
- Forms: React Hook Form with `zodResolver(createNoteSchema)` and `TextField`/`TextareaField`; server field errors map back through `ApiRequestError.fieldErrors`.
- Route: add a lazy route in `app/router/router.tsx` under the authenticated layout, and a nav entry in `app/layouts/nav-items.ts` (set `roles: ["admin"]` for admin pages and wrap the route in `RequireRole`).
- E2E (optional): extend `tests/e2e` with the main flow.

## Checklist

- [ ] Shared Zod schemas used by both API and form
- [ ] Migration generated, grants revoked and re-granted, `pnpm db:verify` passes
- [ ] RLS policies for every operation the API performs; explicit owner filter in queries
- [ ] Routes documented with OpenAPI (summary, error responses)
- [ ] Integration tests including cross-user access
- [ ] Loading, empty and error states in the UI
- [ ] `pnpm lint && pnpm typecheck && pnpm test` green
