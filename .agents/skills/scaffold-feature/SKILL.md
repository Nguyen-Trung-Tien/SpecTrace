---
name: scaffold-feature
description: End-to-end procedure for scaffolding a new vertical feature slice across Drizzle DB, @spectrace/shared, NestJS API, Next.js Web, and Tests in SpecTrace.
---

# Skill: Scaffold Full-Stack Feature Slice

Follow this exact sequence whenever implementing a new domain feature or extending an existing module in SpecTrace. Never skip steps or code Frontend before the `@spectrace/shared` contract exists.

---

## Step 1: Verify Specification & RBAC
1. Read the corresponding Functional Requirement in `docs/01-prd/requirements-spec.md`.
2. Check role permissions and anti-IDOR constraints in `docs/01-prd/rbac-matrix.md`.
3. Confirm endpoint paths, HTTP methods, and `ErrorCode` values in `docs/02-architecture/api-conventions.md`.

## Step 2: Database Layer (`apps/api/src/db/`)
1. Verify table columns, `TIMESTAMPTZ` UTC types, `deleted_at`, and indexes in `docs/02-architecture/database-erd.md`.
2. Add or update Drizzle schema files in `apps/api/src/db/schema/` following `.agents/rules/04-database-drizzle.md`.
3. Export new tables/relations in `apps/api/src/db/schema/index.ts`.
4. Generate and verify SQL migration using `.agents/skills/safe-migration/SKILL.md`.

## Step 3: Shared Contract (`packages/shared/src/`)
1. Add or update enums in `packages/shared/src/enums/`.
2. Add any new `ErrorCode` constants in `packages/shared/src/errors/`.
3. Define request/response Zod schemas and inferred TypeScript types in `packages/shared/src/schemas/<feature>.schema.ts`.
4. Export everything from `packages/shared/src/index.ts`.
5. Run `pnpm --filter @spectrace/shared build` and verify zero TypeScript errors.

## Step 4: Backend Module (`apps/api/src/modules/<feature>/`)
1. **Repository (`<feature>.repository.ts`):**
   - Accept optional `tx?: DbOrTx`.
   - Scope EVERY query by `projectId` and `isNull(table.deletedAt)`.
   - Avoid N+1 queries (use `inArray`, joins, or SQL aggregates).
2. **Service (`<feature>.service.ts`):**
   - Wrap multi-table writes (including counter increment + audit log) in `db.transaction()`.
   - Validate cross-entity ownership (all referenced IDs belong to `projectId`).
   - Emit SSE events ONLY AFTER `db.transaction()` commits.
3. **Controller (`<feature>.controller.ts`):**
   - Mount under `projects/:projectId/<feature>`.
   - Apply `@UseGuards(JwtAuthGuard, ProjectRoleGuard)` and `@Roles(...)`.
   - Bind `nestjs-zod` DTOs created from `@spectrace/shared` schemas.
4. Register the module in `apps/api/src/app.module.ts`.

## Step 5: Frontend Feature (`apps/web/src/features/<feature>/`)
1. Create `hooks/query-keys.ts` with a deterministic Query Key Factory.
2. Create `api/<feature>.api.ts` using the typed fetch client and `@spectrace/shared` types.
3. Create `hooks/use-<feature>.ts` with `useQuery` and `useMutation` (invalidating all cross-feature query keys on success).
4. Register any new SSE event types in the global SSE invalidation handler.
5. Build components in `components/` using `shadcn/ui`, CSS variable tokens (no hardcoded hex), `zodResolver` with `@spectrace/shared` schemas, and explicit Loading/Empty/Error states.
6. Connect the feature inside `apps/web/src/app/(dashboard)/projects/[projectId]/<feature>/page.tsx` keeping `page.tsx` as a thin Server Component where possible.

## Step 6: Tests & Self-Review
1. Write Unit & Integration tests following `.agents/skills/write-tests/SKILL.md`.
2. Run the 7-point audit in `.agents/skills/code-review/SKILL.md`.
3. Execute `pnpm typecheck`, `pnpm lint`, and `pnpm test` after the final edit.
