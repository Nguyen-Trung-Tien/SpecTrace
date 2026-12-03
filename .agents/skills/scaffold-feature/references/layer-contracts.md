# Layer Contracts & Cross-Feature Invalidation Reference

Use this reference when wiring a vertical feature slice across SpecTrace's 4 layers (`db` -> `shared` -> `api` -> `web`).

---

## Table of Contents
1. [Layer Responsibility Boundaries](#1-layer-responsibility-boundaries)
2. [Mandatory Anti-IDOR & Transaction Rules](#2-mandatory-anti-idor--transaction-rules)
3. [Cross-Feature TanStack Query Invalidation Matrix](#3-cross-feature-tanstack-query-invalidation-matrix)
4. [SSE Event to Query Key Mapping](#4-sse-event-to-query-key-mapping)

---

## 1. Layer Responsibility Boundaries

| Layer | Allowed Imports | Forbidden | Required Outputs |
| :--- | :--- | :--- | :--- |
| **`packages/shared`** | `zod` only | `@nestjs/*`, `drizzle-orm`, `react`, `next`, Node `fs`/`crypto` | Enums, `ErrorCode`, Zod schemas, inferred DTO types, `formatEntityCode` |
| **`backend/` Repository** | `drizzle-orm`, `db/schema`, `@spectrace/shared` | Business branching, HTTP req/res, calling other modules' repositories | `findById(projectId, id, tx?)`, `list(projectId, query)`, `create(..., tx)`, `softDelete(projectId, id, tx)` |
| **`backend/` Service** | Own Repository, exported Services (`AuditLogsService`, `ProjectCountersService`, `SseEventBus`), `@spectrace/shared` | Direct `req`/`res` access, calling `sseEventBus` inside `db.transaction` | Business validation, Optimistic Locking checks, `db.transaction()`, post-commit SSE emission |
| **`backend/` Controller** | Own Service, `common/guards`, `nestjs-zod`, `@spectrace/shared` | Drizzle `db` queries, transactions, manual error envelopes | `@Controller("projects/:projectId/<feature>")`, `@UseGuards(JwtAuthGuard, ProjectRoleGuard)`, `@Roles(...)` |
| **`frontend/` Feature** | `@spectrace/shared`, `@/lib/api-client`, `@/components/ui` | Importing `backend/`, hardcoded hex colors, `localStorage` token reads | `hooks/query-keys.ts`, `api/*.api.ts`, `hooks/use-*.ts`, `components/*` |

---

## 2. Mandatory Anti-IDOR & Transaction Rules

1. **Every project-scoped route** MUST start with `/api/v1/projects/:projectId/...`.
2. **Cross-entity ownership check:** If an endpoint accepts secondary IDs (`requirementId`, `testCaseIds`, `testResultId`, `assigneeId`), the Service MUST query those records scoped by `projectId` (and `isNull(deletedAt)`) and reject missing/foreign records with `404` or `403` before mutating data.
3. **Atomic codes:** Obtain `SPC-REQ-XXX`, `SPC-TC-XXX`, `SPC-TR-XXX`, or `SPC-BUG-XXX` via `ProjectCountersService.nextCode(tx, projectId, entityType)` inside the creation transaction.
4. **Audit inside transaction:** Always call `await this.auditLogsService.record(tx, ...)` inside the same `tx` so audit records never diverge from committed mutations.

---

## 3. Cross-Feature TanStack Query Invalidation Matrix

When a mutation succeeds in `frontend/`, invalidate every affected feature cache using its Query Key Factory:

| Mutation Trigger | Query Key Families to Invalidate |
| :--- | :--- |
| Create / Update / Delete **Requirement** | `requirementKeys.all(pid)`, `testCaseKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)` |
| Create / Update / Delete **Test Case** or Link/Unlink | `testCaseKeys.all(pid)`, `requirementKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)` |
| **Acknowledge Review** (`NEEDS_REVIEW` -> `READY`) | `testCaseKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)` |
| Create / Complete **Test Run** or Record **Test Result** | `testRunKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)` |
| Create **Bug** (manual or 1-Click) / Transition **Bug** | `bugKeys.all(pid)`, `testRunKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)` |
| Add / Update / Remove **Project Member** | `projectKeys.members(pid)`, `projectKeys.detail(pid)` |

---

## 4. SSE Event to Query Key Mapping

Register every SSE event emitted by `backend/` in the global frontend SSE subscriber:

| SSE Event Name | Query Keys Invalidated | User Toast Behavior |
| :--- | :--- | :--- |
| `requirement.updated_impact` | `requirementKeys.all(pid)`, `testCaseKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)` | Warning toast showing `reqCode`, `newVersion`, and `flaggedCount` |
| `testcase.reviewed` | `testCaseKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)` | Subtle info toast or silent badge update |
| `testrun.updated` | `testRunKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)` | Silent invalidation unless viewing active run |
| `bug.created` | `bugKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)` | Info toast with `bugCode` and `severity` |
| `bug.status_changed` | `bugKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)` | Silent invalidation (or toast if assigned to current user) |
| `member.updated` | `projectKeys.members(pid)` | Silent invalidation |
