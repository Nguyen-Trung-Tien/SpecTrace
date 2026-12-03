# Rule 01 — Monorepo Architecture & Module Boundaries

**Scope:** Entire repository (`apps/*`, `packages/*`)  
**Authority:** Mandatory

---

## 1. Workspace Dependency Boundaries

1. **Allowed Dependency Direction:**
   - `apps/api` MAY import from `@spectrace/shared`.
   - `apps/web` MAY import from `@spectrace/shared`.
   - `packages/shared` MUST NOT import from `apps/api` or `apps/web`.
2. **Forbidden Cross-App Imports:**
   - `apps/api` MUST NEVER import files from `apps/web` (via relative path, alias, or package name).
   - `apps/web` MUST NEVER import files from `apps/api` (including Drizzle schemas, NestJS DTO classes, or service types).
3. **Zero Framework Dependencies in `packages/shared`:**
   - `packages/shared` MAY depend ONLY on `zod` and pure TypeScript utilities.
   - `packages/shared` MUST NOT import NestJS (`@nestjs/*`, `nestjs-zod`), Drizzle (`drizzle-orm`), React, Next.js, or Node-only built-ins (`fs`, `crypto`, `path`) so it remains 100% browser- and server-safe.

---

## 2. Contract-First Development Rule

1. **Single Source of Truth:** All request/response shapes, enums, `ErrorCode` constants, Bug state-machine transition maps, and entity code formatters (`SPC-REQ-001`) MUST reside in `packages/shared/src/`.
2. **Strict Change Order:** When adding or changing an API endpoint contract:
   - Step 1: Update Zod schemas, enums, or error codes in `packages/shared`.
   - Step 2: Rebuild or typecheck `@spectrace/shared` (`pnpm --filter @spectrace/shared build`).
   - Step 3: Update `apps/api` controller/service/repository.
   - Step 4: Update `apps/web` feature API client, TanStack Query hooks, and forms.
3. **No Duplicate Enums or Types:** Do not redefine `ProjectRole`, `BugStatus`, `TestCaseStatus`, or `ErrorCode` locally in `apps/api` or `apps/web`. Import them from `@spectrace/shared`.

---

## 3. Feature Module Boundaries

1. **Backend (`apps/api/src/modules/<module>/`):**
   - Modules communicate across domain boundaries ONLY through exported NestJS Services (never inject another module's Repository directly).
   - Cross-cutting infrastructure (`JwtAuthGuard`, `ProjectRoleGuard`, `GlobalExceptionFilter`, `ResponseTransformInterceptor`, `AuditLogsService`, `SseEventBus`) lives in `apps/api/src/common/` or dedicated shared modules (`audit-logs`, `events`).
2. **Frontend (`apps/web/src/features/<feature>/`):**
   - Organize domain UI logic inside `src/features/<feature>/` (`api/`, `components/`, `hooks/`, `types/`).
   - Do not import internal components or hooks from another feature's deep subfolders; expose a clean feature barrel or place shared UI primitives in `src/components/`.
   - Keep `src/app/` route files thin: handle routing, layout, auth checks, and server-side prefetching, delegating rich UI to `src/features/`.

---

## 4. API Envelope & Versioning Invariant

1. Prefix all backend routes with `/api/v1` (except health probes only if configured under `/api/v1/health/*`).
2. Wrap all JSON responses in the canonical envelope defined in `docs/02-architecture/api-conventions.md`:
   - Success: `{ success: true, data, meta: { requestId, timestamp, pagination? } }`
   - Error: `{ success: false, error: { code, message, details? }, meta: { requestId, timestamp } }`
