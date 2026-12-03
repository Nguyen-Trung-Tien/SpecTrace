# Workflow: Bug Fix Flow (Test-Driven Root Cause Resolution)

**Trigger:** Mandatory whenever fixing any defect, failing test, race condition, security issue, or UI regression in SpecTrace.

---

## Steps

1. **Reproduce & Isolate Root Cause:**
   - Read the error log, stack trace, `requestId` Pino output, or failing test output completely.
   - Trace the request end-to-end (`Web Hook` → `Controller/Guard` → `Service` → `Repository` → `PostgreSQL`) to pinpoint the true root cause. Never apply surface-level band-aids.

2. **Write a Failing Test First (RED):**
   - Add a minimal, deterministic test (Vitest unit, Supertest integration, or Playwright E2E) that reproduces the exact bug and fails against current code.
   - Run the test to confirm it fails for the expected reason.

3. **Check Rule & Impact Scope:**
   - If fixing an API contract mismatch, update `packages/shared` first.
   - If fixing a multi-table inconsistency or race condition, verify `db.transaction()`, `project_counters`, or Optimistic Locking (`expectedVersion`).

4. **Implement Minimal Root-Cause Fix (GREEN):**
   - Apply the cleanest fix in the right architectural layer without duplicating logic or breaking existing callers.

5. **Run Verification Suite:**
   - Re-run the previously failing test and confirm it passes.
   - Run the affected module's full test suite plus `pnpm typecheck` and `pnpm lint`.

6. **7-Point Self-Review & Documentation Sync:**
   - Audit the diff with `.agents/skills/code-review/SKILL.md`.
   - If the bug revealed a missing architectural constraint or undocumented edge case, update the relevant `docs/` file or `.agents/rules/` entry so the mistake cannot recur.
