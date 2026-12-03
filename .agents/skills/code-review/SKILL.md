---
name: code-review
description: Mandatory 7-point self-audit checklist for SpecTrace detecting IDOR, Race Conditions, Partial Updates, N+1 Queries, Stale Cache, Timezone Bugs, and SSE Memory Leaks.
---

# Skill: 7-Point SpecTrace Self-Review Checklist

Before reporting ANY coding task as complete, inspect your entire git diff against all 7 silent failure classes below. If any check fails, fix it and re-verify before responding.

---

## Check 1: IDOR (Insecure Direct Object Reference)
- [ ] Are all domain endpoints nested under `/api/v1/projects/:projectId/...`?
- [ ] Do all project controllers enforce `@UseGuards(JwtAuthGuard, ProjectRoleGuard)` and `@Roles(...)` matching `docs/01-prd/rbac-matrix.md`?
- [ ] Does every Repository query (`findById`, `list`, `update`, `softDelete`) explicitly filter by `eq(table.projectId, projectId)` AND `isNull(table.deletedAt)`?
- [ ] When linking entities (Requirement <-> Test Case, Test Run -> Test Cases, 1-Click Bug -> Result/Requirement, Bug Assignee), does the Service verify that EVERY referenced ID belongs to `:projectId`?

## Check 2: Race Conditions & Concurrency
- [ ] Are entity codes (`SPC-REQ-XXX`, `SPC-TC-XXX`, `SPC-TR-XXX`, `SPC-BUG-XXX`) generated exclusively via `project_counters` `ON CONFLICT DO UPDATE ... RETURNING` inside the creation transaction?
- [ ] Does Requirement content update enforce Optimistic Locking (`WHERE id = :id AND version = :expectedVersion`), returning `409 REQ_VERSION_CONFLICT` on 0 updated rows?
- [ ] Does Refresh Token rotation atomically revoke the old token and detect reuse of already-revoked tokens (`401 AUTH_TOKEN_REUSED` + family revocation)?
- [ ] Are duplicate link/member inserts guarded by PostgreSQL unique constraints mapped to clean `409` domain errors?

## Check 3: Partial Updates & Transaction Boundaries
- [ ] Does every multi-table write run inside a single `await db.transaction(async (tx) => { ... })`?
- [ ] Is `tx` passed down to ALL repository calls and `AuditLogsService.record(tx, ...)` inside the transaction?
- [ ] In `RequirementsService.update`, are Requirement update, `requirement_versions` insert, linked `test_cases` flagging (`NEEDS_REVIEW`), and `audit_logs` in the SAME transaction?
- [ ] Are SSE events (`sseEventBus.emitToProject`) emitted strictly AFTER `db.transaction()` completes, never inside the transaction callback?

## Check 4: N+1 Queries & Database Efficiency
- [ ] Are there zero `await db...` or `await repository...` calls inside `for`, `while`, or `.map(async ...)` loops?
- [ ] Do Traceability Matrix and list endpoints use `inArray(...)`, `JOIN`, or `DISTINCT ON` batch loading instead of per-row queries?
- [ ] Do Dashboard metrics use PostgreSQL `COUNT(*) FILTER (WHERE ...)` aggregates rather than loading rows into Node.js memory?

## Check 5: Stale Frontend Cache & Optimistic UI Rollback
- [ ] Does every TanStack Query mutation invalidate ALL affected cross-feature query keys (e.g., Requirement update invalidates `requirements`, `test-cases`, `traceability`, and `dashboard`)?
- [ ] Does the SSE client listener invalidate matching Query Key Factory keys on incoming events?
- [ ] Do Optimistic UI interactions (Kanban Bug drag-and-drop, Test Case step reorder) snapshot previous cache state and roll back cleanly on error (`403`/`422`)?

## Check 6: Timezone & Serialization Bugs
- [ ] Do all new/modified database timestamp columns use `TIMESTAMPTZ` (`{ withTimezone: true }`)?
- [ ] Are all API timestamps serialized as UTC ISO-8601 strings without local server timezone shifting?
- [ ] Are `passwordHash`, `tokenHash`, and raw tokens completely excluded from API responses and Pino logs?

## Check 7: SSE Resource & Memory Leaks
- [ ] Does the SSE handler listen on BOTH `req.raw.on("close", cleanup)` and `reply.raw.on("error", cleanup)` with an idempotent `cleanup()`?
- [ ] Does `cleanup()` clear the `25s` heartbeat `setInterval`, remove the client from `Map<projectId, Set>`, delete empty project entries from the `Map`, and decrement the per-user connection counter?
- [ ] Does the broadcast loop check `!reply.raw.writableEnded && !reply.raw.destroyed` before writing frames?
