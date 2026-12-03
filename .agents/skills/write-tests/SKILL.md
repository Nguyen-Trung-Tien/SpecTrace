---
name: write-tests
description: Author deterministic Vitest unit, Supertest PostgreSQL integration, and Playwright E2E tests for SpecTrace Services, Guards, ACID transactions, concurrency, and SSE cleanup. Use when adding tests for a feature or reproducing a bug before fixing it. Not for static diff auditing (use code-review).
---

# Write Tests

Verify SpecTrace behavior across unit, PostgreSQL integration, and browser E2E layers without skipping specs, weakening assertions, or touching `spectrace_dev`.

## Progressive Disclosure Map

| Need | Resource |
| :--- | :--- |
| FR coverage matrix, 5-role seed fixtures & DB isolation rules | [references/test-matrix-and-fixtures.md](references/test-matrix-and-fixtures.md) |
| Vitest + Supertest specs (IDOR, Counter Concurrency, Rollback, SSE Leak) | [examples/spec-patterns.md](examples/spec-patterns.md) |
| Reusable feature test plan checklist | [resources/test-plan-template.md](resources/test-plan-template.md) |
| Automated test hygiene scanner (`--help` supported) | `scripts/check-test-hygiene.mjs` |

## State Check Before Starting

1. Confirm `TEST_DATABASE_URL` points to an isolated test database (`spectrace_test`), NEVER `spectrace_dev`.
2. For bug fixes, follow `.agents/workflows/bug-fix-flow.md` and confirm the new regression test fails BEFORE applying the fix.

## Workflow

1. **Plan Coverage Using the Test Matrix:**
   Read [references/test-matrix-and-fixtures.md](references/test-matrix-and-fixtures.md) and map required tests across:
   - **Shared Unit (Vitest):** Zod validation edges, Bug state transitions, CSV formula escaping, code formatter.
   - **API Unit (Vitest):** Service branching, exact `AppException` `error.code`, and `SseEventBus` 100-cycle disconnect zero-leak test.
   - **API Integration (Vitest + Supertest against `TEST_DATABASE_URL`):** All 5 RBAC roles + cross-project IDOR denial, 20-parallel `Promise.all` atomic counter test, ACID transaction rollback test, snapshot freeze immutability, 1-Click Bug inheritance.
   - **Web E2E (Playwright):** Critical cross-role browser journeys.
2. **Write Deterministic Specs:**
   Follow [examples/spec-patterns.md](examples/spec-patterns.md); isolate fixtures per test (`beforeEach` truncate/seed), avoid `sleep` timers, and assert exact HTTP status + `error.code`.
3. **Run Hygiene Scanner & Test Suites:**
   ```bash
   node .agents/skills/write-tests/scripts/check-test-hygiene.mjs .
   pnpm test
   pnpm --filter @spectrace/api test:e2e
   ```

## Failure Modes & Recovery

- **Tests fail due to shared DB state across suites:** Truncate tables with `RESTART IDENTITY CASCADE` in `beforeEach` or run Supertest suites with `--poolOptions.threads.singleThread` / `--fileParallelism=false`.
- **Skipped or `.only` test flagged by hygiene check:** Remove `.skip`/`.only`, fix the underlying flakiness, and re-run.

## Output Format

Report:
1. **Tests Added/Updated** (file paths and scenarios covered).
2. **Hygiene Check Output** (`check-test-hygiene.mjs`).
3. **Observed Test Execution Output** (exact pass/fail counts for `pnpm test`, `test:e2e`, and Playwright if run).
