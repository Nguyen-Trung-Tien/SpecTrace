---
name: scaffold-feature
description: Scaffold a new full-stack vertical feature slice across Drizzle DB, @spectrace/shared Zod contracts, NestJS API, Next.js features, and tests. Use when creating a new domain module or adding a new end-to-end capability to SpecTrace. Not for bug fixes (use bug-fix-flow) or standalone DB schema edits (use safe-migration).
---

# Scaffold Feature

Build SpecTrace features strictly contract-first in vertical slices so database schemas, shared Zod contracts, NestJS guards, Next.js caches, and automated tests stay synchronized.

## Progressive Disclosure Map

Load supporting files on demand rather than reading everything upfront:

| Need | Resource |
| :--- | :--- |
| Layer boundaries, RBAC & TanStack Query invalidation matrix | [references/layer-contracts.md](references/layer-contracts.md) |
| Annotated end-to-end `requirements` vertical slice reference | [examples/vertical-slice-requirement.md](examples/vertical-slice-requirement.md) |
| Copy-ready layer templates (Zod, Repo, Service, Controller, Query Keys) | [resources/templates.md](resources/templates.md) |
| Machine-readable file & export blueprint | [resources/feature-blueprint.json](resources/feature-blueprint.json) |
| Automated feature directory & boundary validator | `scripts/verify-feature-structure.mjs` |

## State Check Before Starting

Verify workspace prerequisites before writing code:
1. Check `docs/01-prd/requirements-spec.md`, `docs/01-prd/rbac-matrix.md`, and `docs/02-architecture/api-conventions.md` for the target feature's FR, role matrix, endpoint paths, and `ErrorCode` names.
2. Confirm `@spectrace/shared` builds cleanly (`pnpm --filter @spectrace/shared build`) or inspect `packages/shared/src/index.ts`.

## Workflow

1. **Database Schema & Migration (`backend/src/db/`)**
   - Declare tables/columns in `snake_case` using `TIMESTAMPTZ` (UTC) and `deleted_at` for soft-deletable entities; export from `backend/src/db/schema/index.ts`.
   - Generate and inspect the SQL migration using `.agents/skills/safe-migration/SKILL.md`.
2. **Shared Contract First (`packages/shared/src/`)**
   - Define enums, `ErrorCode` entries, and pure Zod request/response schemas (zero NestJS/Drizzle/React imports) and re-export from `packages/shared/src/index.ts`.
   - Rebuild `@spectrace/shared` before touching `backend/` or `frontend/`.
3. **Backend 3-Layer Module (`backend/src/modules/<feature>/`)**
   - **Repository:** Accept optional `tx?: DbOrTx`; scope every query by `projectId` and `isNull(table.deletedAt)`.
   - **Service:** Wrap multi-table writes (plus `project_counters` & `AuditLogsService.record`) in `db.transaction()`; emit SSE events strictly AFTER commit.
   - **Controller:** Mount under `projects/:projectId/<feature>`, apply `JwtAuthGuard`, `ProjectRoleGuard`, `@Roles(...)`, `nestjs-zod` DTOs, and mandatory Swagger decorators (`@ApiTags`, `@ApiBearerAuth`, `@ApiOperation`, `@ApiResponse`) so `/api/docs` stays synchronized.
4. **Frontend Feature Slice (`frontend/src/features/<feature>/`)**
   - Add `hooks/query-keys.ts`, `api/<feature>.api.ts`, `hooks/use-<feature>.ts` (cross-feature cache invalidation), and `components/` using Tailwind CSS variable tokens, `zodResolver`, and Loading/Empty/Error states.
   - **Mandatory i18n (`next-intl`):** Never hardcode UI strings in JSX. Use `useTranslations("<namespace>")` / `getTranslations("<namespace>")`, format UTC dates with `useFormatter()`, map backend `error.code` to `errors.<CODE>`, and update **both** `frontend/messages/en.json` and `frontend/messages/vi.json` simultaneously (including any new `errors.<CODE>` or `notifications.<type>` keys).
   - Wire into a thin App Router `page.tsx` and register SSE invalidation handlers if the feature emits events.
   - For detailed layer contracts, read [references/layer-contracts.md](references/layer-contracts.md).

## Failure Modes & Recovery

- **Cross-app import error (`backend/` ↔ `frontend/`):** Move shared types/schemas into `packages/shared` and rebuild `@spectrace/shared`.
- **Missing `@spectrace/shared` exports in IDE/build:** Run `pnpm --filter @spectrace/shared build` before running `api` or `web` typecheck.
- **SSE emitted before DB commit:** Move `sseEventBus.emitToProject(...)` outside `await this.db.transaction(...)`.
- **Missing or mismatched i18n keys (`IntlMessages` typecheck error):** Ensure every new translation key added in JSX or `errors.<CODE>` is present in both `frontend/messages/en.json` and `frontend/messages/vi.json` under the matching namespace.

## Validation Loop

Run the validator and workspace checks after implementation; fix any failures and re-run before completing:
```bash
node .agents/skills/scaffold-feature/scripts/verify-feature-structure.mjs <feature-slug>
pnpm typecheck
pnpm lint
pnpm test
```
Complete `.agents/skills/code-review/SKILL.md` before finishing.

## Output Format

Report:
1. **Files Created/Modified** across DB, `packages/shared`, `backend/`, `frontend/`, and tests.
2. **Structure Validator Output** (`verify-feature-structure.mjs`).
3. **Checks Executed** (`typecheck`, `lint`, `test` with observed pass/fail counts).
