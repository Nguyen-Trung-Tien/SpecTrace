---
name: code-review
description: Audit SpecTrace diffs and modules against 7 silent failure classes (IDOR, race conditions, partial updates, N+1 queries, stale cache, timezone bugs, and SSE memory leaks). Use before reporting any coding task complete or reviewing PRs. Not for test generation (use write-tests).
---

# Code Review

Execute a deterministic static scan plus structured 7-class diff review before signing off on any code change in SpecTrace.

## Progressive Disclosure Map

| Need | Resource |
| :--- | :--- |
| Deep diagnostic signals & remediation for all 7 failure classes | [references/seven-failure-classes.md](references/seven-failure-classes.md) |
| Bad vs Good SpecTrace code pairs for each failure class | [examples/anti-patterns-and-fixes.md](examples/anti-patterns-and-fixes.md) |
| Standardized review sign-off report template | [resources/review-report-template.md](resources/review-report-template.md) |
| Automated static code red-flag scanner (`--help` supported) | `scripts/static-audit.mjs` |

## State Check Before Starting

1. Inspect changed files (`git diff --name-only` or `git status --short`) to identify affected layers (`db`, `shared`, `api`, `web`).
2. Run the automated static audit first to catch mechanical violations immediately.

## Workflow

1. **Run Static Red-Flag Audit:**
   ```bash
   node .agents/skills/code-review/scripts/static-audit.mjs .
   ```
   Resolve every `P0` violation before proceeding.
2. **Audit All 7 Silent Failure Classes Against the Diff:**
   Read [references/seven-failure-classes.md](references/seven-failure-classes.md) when reviewing non-trivial Service, Repository, SSE, or TanStack Query code:
   - **Class 1 — IDOR:** Project-scoped routes (`/api/v1/projects/:projectId/...`), `JwtAuthGuard` + `ProjectRoleGuard` + `@Roles`, Repository `projectId` + `deletedAt IS NULL`, cross-entity ownership checks.
   - **Class 2 — Race Conditions & State Machines:** Atomic `project_counters` upsert, Optimistic Locking (`version`/`updatedAt` in `UPDATE ... WHERE` returning `409 RESOURCE_CONFLICT` on `requirements`, `test_cases`, `bugs`), Refresh Token Mutex (`refreshPromise` singleton lock in `frontend/src/lib/api-client.ts` + reuse detection), and Bug State Machine (`ALLOWED_BUG_TRANSITIONS` enforced in both Backend Service and Frontend Kanban).
   - **Class 3 — Partial Updates:** Multi-table writes inside a single `db.transaction(tx)` with `tx` passed to `AuditLogsService.record`, SSE emitted strictly AFTER commit.
   - **Class 4 — N+1 Queries:** Zero `await db...` in loops; batched `inArray` / `DISTINCT ON` / `COUNT(*) FILTER`.
   - **Class 5 — Stale Cache & Route Resilience:** Complete cross-feature TanStack Query invalidation + SSE event sync (including `notifications` invalidation on SSE reconnect / token refresh) + Optimistic UI rollback + URL `searchParams` state sync and `loading.tsx`/`error.tsx`/`not-found.tsx`.
   - **Class 6 — Timezone & Serialization:** `TIMESTAMPTZ` UTC everywhere; no `passwordHash`/`tokenHash` leaked in responses or Pino logs.
   - **Class 7 — SSE Memory Leaks:** Idempotent `cleanup()` on `req.raw.on("close")` & `reply.raw.on("error")`, `clearInterval`, `Map` key pruning, per-user connection cap.
3. **Severity Gate:**
   - **P0 (Blocker):** IDOR, missing transaction on multi-table write, SSE before commit, XSS, secret leakage, uncleaned SSE timer, missing Refresh Token Mutex (`refreshPromise`), bypassed `ALLOWED_BUG_TRANSITIONS`. MUST fix before merge.
   - **P1 (High):** N+1 query, missing cache invalidation, missing Optimistic Lock check (`409 RESOURCE_CONFLICT`). MUST fix before merge.
   - **P2 (Medium):** Minor refactor or test gap; track explicitly.

## Failure Modes & Recovery

- **Script flags test fixture intentionally testing an unsafe pattern:** Verify whether the finding is inside a negative test fixture; never suppress production code findings.
- **Any P0/P1 finding discovered:** Fix the root cause, re-run `static-audit.mjs`, and re-run `pnpm typecheck`, `pnpm lint`, and `pnpm test`.

## Output Format

Follow [resources/review-report-template.md](resources/review-report-template.md) summarizing status across all 7 classes, exact `file:line` findings, and final sign-off decision (`APPROVED` or `CHANGES_REQUIRED`).
