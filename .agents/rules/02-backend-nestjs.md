# Rule 02 — Backend NestJS + Fastify Standards

**Scope:** `apps/api/**`  
**Authority:** Mandatory

---

## 1. Strict 3-Layer Module Architecture

Every domain module (`auth`, `projects`, `requirements`, `test-cases`, `test-runs`, `bugs`, `traceability`, `audit-logs`) MUST enforce clear separation of concerns:

1. **Controller (`*.controller.ts`):**
   - Responsibility: HTTP routing, decorators (`@Roles`, `@UseGuards`), `nestjs-zod` DTO binding, extracting `req.user` and route params, and calling Service methods.
   - Forbidden: Direct Drizzle/SQL queries, transaction management (`db.transaction`), business branching, or throwing raw database errors.
2. **Service (`*.service.ts`):**
   - Responsibility: Business rules, RBAC state-machine checks (e.g., Bug transitions), Optimistic Locking verification (`expectedVersion`), transaction orchestration (`await this.db.transaction(...)`), writing `audit_logs` inside the transaction, and emitting SSE events **after** transaction commit.
   - Forbidden: Reading HTTP `req`/`res` objects directly (pass extracted `actorId`, `ipAddress`, `userAgent` metadata from controller) or embedding raw SQL strings when Repository methods belong in the repository layer.
3. **Repository (`*.repository.ts`):**
   - Responsibility: All Drizzle ORM queries (`select`, `insert`, `update`, `onConflictDoUpdate`), accepting an optional `tx` (`DbOrTx`) parameter so methods participate seamlessly in Service transactions.
   - Mandatory Scoping: Every project-scoped query (`findById`, `list`, `update`, `softDelete`) MUST take `projectId: string` as an explicit parameter and include `eq(table.projectId, projectId)` and `isNull(table.deletedAt)` (for soft-deletable tables).

---

## 2. Transactions & Atomicity

1. **Mandatory Transaction Boundary:** Any operation mutating 2 or more tables MUST run inside `await this.db.transaction(async (tx) => { ... })`, passing `tx` to all participating Repository and `AuditLogsService.record(tx, ...)` calls.
2. **Critical Transactional Flows:**
   - `ProjectsService.create`: insert `projects` + insert `project_members` (`ADMIN`) + `audit_logs`.
   - `RequirementsService.create`: atomic `project_counters` + insert `requirements` + insert `requirement_versions` (v1) + `audit_logs`.
   - `RequirementsService.update`: verify `version = expectedVersion` + insert `requirement_versions` + bulk update linked `test_cases` to `NEEDS_REVIEW` + insert `audit_logs` (`VERSION_BUMP` & `FLAG_NEEDS_REVIEW`).
   - `TestCasesService.acknowledgeReview`: update `test_cases.status = 'READY'` + update `req_testcase_links.linked_req_version` to current `requirements.version` + `audit_logs`.
   - `TestRunsService.create`: atomic `project_counters` + insert `test_runs` + batch insert `test_results` with frozen `test_case_snapshot` + `audit_logs`.
   - `BugsService.createFromResult`: verify `test_result.status === 'FAIL'` + atomic `project_counters` + insert `bugs` + `audit_logs`.
3. **Post-Commit SSE Rule:** Call `this.sseEventBus.emitToProject(...)` ONLY on the line AFTER `await this.db.transaction(...)` resolves.

---

## 3. Guards & Anti-IDOR Enforcement

1. **Default-Protected Endpoints:** Apply `JwtAuthGuard` globally (opt out explicitly with `@Public()` ONLY for `/auth/register`, `/auth/login`, `/auth/refresh`, and `/health/*`).
2. **Project Membership & Role Guard:** Every route under `/api/v1/projects/:projectId/...` MUST use `ProjectRoleGuard` and declare allowed roles via `@Roles(...)` matching `docs/01-prd/rbac-matrix.md`.
3. **Cross-Entity Ownership Verification:** When linking or referencing secondary IDs (`requirementId`, `testCaseId`, `testResultId`, `assigneeId`), Services MUST verify every referenced entity belongs to the same `projectId` (and `assigneeId` is an active member of `projectId`).

---

## 4. Fastify & Serialization Rules

1. **No Sensitive Fields in Responses:** Never return `passwordHash` (`users`), `tokenHash` (`refresh_tokens`), or internal stack traces in API responses. Use explicit column projection (`db.select({ id: users.id, email: users.email, ... })`) or typed mapper functions.
2. **Fastify Raw Stream Caution:** In `events.controller.ts` (SSE), configure CORS/headers directly on `reply.raw` only after guards pass, and NEVER call `reply.send()` after hijacking or writing to `reply.raw`.
3. **Async Error Propagation:** Throw typed domain exceptions (`AppException(ErrorCode.REQ_VERSION_CONFLICT, HttpStatus.CONFLICT, details)`) caught by `GlobalExceptionFilter`. Never silently swallow `catch (err)` blocks.
