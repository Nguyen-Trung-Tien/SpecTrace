---
name: write-tests
description: Testing standards for SpecTrace using Vitest, Supertest (against PostgreSQL), and Playwright for Services, Guards, ACID Transactions, and E2E flows.
---

# Skill: Writing Tests in SpecTrace

Every feature or bug fix requires automated verification matching its risk profile. Never weaken assertions or skip tests (`it.skip`, `describe.skip`) to make a suite pass.

---

## 1. Test Pyramid & Tooling

| Layer | Runner | Target | Database |
| :--- | :--- | :--- | :--- |
| **Shared Unit** | Vitest | `packages/shared` schemas, Bug state machine transitions, code formatters, CSV sanitizer | None |
| **API Unit** | Vitest | Service business branching, RBAC Guard metadata logic, SSE Event Bus cleanup | Mocked repositories / streams |
| **API Integration** | Vitest + Supertest | Full NestJS pipeline (`Guard -> ZodPipe -> Service -> Drizzle -> PostgreSQL 16`) | Real PostgreSQL (`TEST_DATABASE_URL`) |
| **Frontend E2E** | Playwright | Critical cross-role user journeys in real browser | Live API + Test DB |

---

## 2. Backend Service & Guard Unit Test Rules

1. **Test Both Success and Failure Error Codes:** Assert exact `AppException` `error.code` and HTTP status (e.g., `REQ_VERSION_CONFLICT`, `BUG_INVALID_TRANSITION`, `PROJECT_LAST_ADMIN`).
2. **SSE Leak Test Standard:** When testing `SseEventBus` or `EventsController`, simulate 100 connect/disconnect cycles using mock `EventEmitter` streams and assert:
   - Active subscriber count for `projectId` returns to `0`.
   - Project key is pruned from the `Map`.
   - Active heartbeat timers are cleared (`vi.getTimerCount() === 0`).

---

## 3. PostgreSQL Integration Test Rules (`Supertest`)

1. **Database Isolation:** Truncate tables or run clean seed fixtures in `beforeEach` against `TEST_DATABASE_URL` (never run integration tests against `spectrace_dev`).
2. **Mandatory Security & Concurrency Suites:**
   - **RBAC & Anti-IDOR Matrix:** For every project endpoint, verify authorized roles succeed (`200`/`201`), unauthorized roles in the same project get `403 PROJECT_FORBIDDEN_ROLE`, and members of Project B trying to access Project A resources (or link Project B Test Case into Project A Requirement) get `403`/`404`.
   - **Atomic Counter Concurrency:** Fire `20` parallel `POST` requests with `Promise.all` and assert `20` unique sequential codes (`SPC-REQ-001` .. `SPC-REQ-020`) with zero `500` or `409` errors.
   - **ACID Transaction Rollback:** Spy/mock an error on `AuditLogsService.record` during `RequirementsService.update` and assert `requirements.version` did NOT increment, no `requirement_versions` row was created, linked `test_cases` stayed `READY`, and no SSE event was emitted.
   - **Test Case Snapshot Immutability:** Create a Test Run containing a Test Case, modify the original Test Case steps afterward, and assert the `test_results.test_case_snapshot` in the Test Run remains unchanged.
   - **1-Click Bug Inheritance:** Create a Bug from a `FAIL` Test Result and assert `test_result_id`, `test_case_id`, `requirement_id`, `steps_to_reproduce`, and `environment` match the snapshot.

---

## 4. Playwright E2E Test Rules

Keep Playwright specs focused on the 3 core closed-loop journeys:
1. **Auth & Project RBAC:** Register/Login, switch project, verify `VIEWER` cannot see/trigger mutation buttons.
2. **Impact Analysis Realtime Loop:** Open 2 browser contexts (BA + QA on same Project) → BA updates Requirement → QA receives SSE toast & `NEEDS_REVIEW` badge → QA opens Diff and clicks "Mark as Reviewed (Ready)".
3. **Test Execution → Bug → Verify Loop:** QA executes Test Run → marks Step 2 `FAIL` → clicks 1-Click "Create Bug" → DEV moves Bug `OPEN` → `IN_PROGRESS` → `FIXED` → QA moves `VERIFIED` → `CLOSED` → verify Traceability Matrix reflects updated status.
