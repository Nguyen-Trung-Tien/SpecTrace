# Diagnostic Guide: The 7 Silent Failure Classes

Use this reference to detect subtle defects that compile cleanly and pass naive happy-path tests but fail under concurrency, multi-tenant traffic, or long-running sessions.

---

## Table of Contents
1. [IDOR (Insecure Direct Object Reference)](#1-idor-insecure-direct-object-reference)
2. [Race Conditions & Concurrency](#2-race-conditions--concurrency)
3. [Partial Updates & Transaction Drift](#3-partial-updates--transaction-drift)
4. [N+1 Queries & Memory Aggregation](#4-n1-queries--memory-aggregation)
5. [Stale Frontend Cache & Broken Optimistic Rollback](#5-stale-frontend-cache--broken-optimistic-rollback)
6. [Timezone Drift & Sensitive Data Leakage](#6-timezone-drift--sensitive-data-leakage)
7. [SSE Resource & Memory Leaks](#7-sse-resource--memory-leaks)

---

## 1. IDOR (Insecure Direct Object Reference)
- **Detection Signals:**
  - Controller route missing `:projectId` prefix or `@UseGuards(JwtAuthGuard, ProjectRoleGuard)` or `@Roles(...)`.
  - Repository `findById(id)` missing `projectId` in `WHERE`.
  - Link/Create endpoint accepting `requirementId`, `testCaseId`, `testResultId`, or `assigneeId` without verifying every ID belongs to `:projectId`.
- **Remediation:** Enforce all 3 anti-IDOR layers defined in `docs/01-prd/rbac-matrix.md`.

## 2. Race Conditions & Concurrency
- **Detection Signals:**
  - Generating codes via `SELECT MAX(...) + 1` or `COUNT(*) + 1`.
  - Updating `requirements` without checking `eq(requirements.version, expectedVersion)` in `WHERE`.
  - Refresh endpoint verifying token without atomically revoking and checking `revokedAt !== null` for reuse detection.
- **Remediation:** Use `project_counters` atomic `ON CONFLICT DO UPDATE ... RETURNING`, optimistic lock `WHERE` predicates (`409 REQ_VERSION_CONFLICT`), and transactional token rotation.

## 3. Partial Updates & Transaction Drift
- **Detection Signals:**
  - Service performs two sequential `await this.repo...` writes without `await this.db.transaction(async (tx) => ...)`.
  - A repository call inside `db.transaction` omits the `tx` argument and falls back to `this.db` (executes outside the transaction!).
  - `sseEventBus.emitToProject(...)` called inside `db.transaction(...)`.
- **Remediation:** Pass `tx` to EVERY repository and `AuditLogsService.record(tx, ...)` call; move SSE emission strictly after `await this.db.transaction(...)`.

## 4. N+1 Queries & Memory Aggregation
- **Detection Signals:**
  - `for (...) { await this.repo.find... }` or `Promise.all(items.map(i => this.repo.find...(i.id)))`.
  - Loading all rows of `test_results` or `bugs` into Node.js only to call `.filter().length`.
- **Remediation:** Use `inArray`, PostgreSQL `DISTINCT ON`, and `COUNT(*) FILTER (WHERE ...)`.

## 5. Stale Frontend Cache & Broken Optimistic Rollback
- **Detection Signals:**
  - `useUpdateRequirement` invalidates only `requirementKeys`, leaving `testCaseKeys` (`NEEDS_REVIEW` badge) and `traceabilityKeys` stale.
  - `onMutate` updates cache optimistically without `onError` restoring `context.previous`.
- **Remediation:** Follow the Cross-Feature Invalidation Matrix in `.agents/skills/scaffold-feature/references/layer-contracts.md`.

## 6. Timezone Drift & Sensitive Data Leakage
- **Detection Signals:**
  - Drizzle schema using `timestamp("...")` without `{ withTimezone: true }`.
  - Converting dates to local strings on the backend instead of UTC ISO-8601.
  - Returning raw `users` row (`passwordHash`) or logging `headers.cookie` / `authorization`.
- **Remediation:** Enforce `TIMESTAMPTZ`, explicit column projection, and Pino log redaction.

## 7. SSE Resource & Memory Leaks
- **Detection Signals:**
  - `setInterval` created for heartbeat without a guaranteed `clearInterval` on BOTH `req.raw.on("close")` and `reply.raw.on("error")`.
  - `Map<projectId, Set<SseClient>>` retains empty `Set` entries forever.
  - Missing `!reply.raw.writableEnded && !reply.raw.destroyed` guard before stream writes.
- **Remediation:** Implement an idempotent `cleanup()` and per-user cap (`max 5`) per `.agents/rules/05-security-and-errors.md`.
