# Rule 01 — Monorepo Architecture & Module Boundaries

**Scope:** Entire repository (`backend/`, `frontend/`, `packages/*`)  
**Authority:** Mandatory

---

## 1. Workspace Dependency Boundaries

1. **Allowed Dependency Direction:**
   - `backend/` MAY import from `@spectrace/shared`.
   - `frontend/` MAY import from `@spectrace/shared`.
   - `packages/shared` MUST NOT import from `backend/` or `frontend/`.
2. **Forbidden Cross-App Imports:**
   - `backend/` MUST NEVER import files from `frontend/` (via relative path, alias, or package name).
   - `frontend/` MUST NEVER import files from `backend/` (including Drizzle schemas, NestJS DTO classes, or service types).
3. **Zero Framework Dependencies in `packages/shared`:**
   - `packages/shared` MAY depend ONLY on `zod` and pure TypeScript utilities.
   - `packages/shared` MUST NOT import NestJS (`@nestjs/*`, `nestjs-zod`), Drizzle (`drizzle-orm`), React, Next.js, or Node-only built-ins (`fs`, `crypto`, `path`) so it remains 100% browser- and server-safe.

---

## 2. Contract-First Development Rule

1. **Single Source of Truth:** All request/response shapes, enums, `ErrorCode` constants, Bug state-machine transition map (`ALLOWED_BUG_TRANSITIONS`), and entity code formatters (`SPC-REQ-001`) MUST reside in `packages/shared/src/`.
2. **Strict Change Order:** When adding or changing an API endpoint contract:
   - Step 1: Update Zod schemas, enums, or error codes in `packages/shared`.
   - Step 2: Rebuild or typecheck `@spectrace/shared` (`pnpm --filter @spectrace/shared build`).
   - Step 3: Update `backend/` controller/service/repository.
   - Step 4: Update `frontend/` feature API client, TanStack Query hooks, and forms.
3. **No Duplicate Enums or Types:** Do not redefine `ProjectRole`, `BugStatus`, `TestCaseStatus`, or `ErrorCode` locally in `backend/` or `frontend/`. Import them from `@spectrace/shared`.

---

## 3. Feature Module Boundaries

1. **Backend (`backend/src/modules/<module>/`):**
   - Modules communicate across domain boundaries ONLY through exported NestJS Services (never inject another module's Repository directly).
   - Cross-cutting infrastructure (`JwtAuthGuard`, `ProjectRoleGuard`, `GlobalExceptionFilter`, `ResponseTransformInterceptor`, `AuditLogsService`, `SseEventBus`) lives in `backend/src/common/` or dedicated shared modules (`audit-logs`, `events`).
2. **Frontend (`frontend/src/features/<feature>/`):**
   - Organize domain UI logic inside `src/features/<feature>/` (`api/`, `components/`, `hooks/`, `types/`).
   - Do not import internal components or hooks from another feature's deep subfolders; expose a clean feature barrel or place shared UI primitives in `src/components/`.
   - Keep `src/app/` route files thin: handle routing, layout, auth checks, and server-side prefetching, delegating rich UI to `src/features/`.

---

## 4. API Envelope & Versioning Invariant

1. Prefix all backend routes with `/api/v1/` (except `/api/health` and `/api/docs`).
2. Wrap all JSON responses in the canonical envelope defined in `docs/02-architecture/api-conventions.md`:
   - Success: `{ success: true, data, meta: { requestId, timestamp, pagination? } }`
   - Error: `{ success: false, error: { code, message, details? }, meta: { requestId, timestamp } }`

---

## 5. Strict TypeScript & Fail-Fast Environment Validation

1. **Strict TypeScript (`packages/config-typescript`):** Enable `"noUncheckedIndexedAccess": true` (alongside `"strict": true`) in shared `tsconfig` presets so array/record indexing is always null-checked.
2. **Fail-Fast Env Validation:** Both `backend/` and `frontend/` MUST validate all required environment variables using Zod at application startup and crash immediately with a clear error if any variable is missing or invalid.
