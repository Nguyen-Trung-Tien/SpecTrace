# Test Coverage Matrix, Fixtures & Isolation Rules

---

## Table of Contents
1. [5-Role Seed Fixtures (`SPC` Demo Project)](#1-5-role-seed-fixtures-spc-demo-project)
2. [Mandatory FR Coverage Matrix](#2-mandatory-fr-coverage-matrix)
3. [Database Isolation & Parallelism Rules](#3-database-isolation--parallelism-rules)

---

## 1. 5-Role Seed Fixtures (`SPC` Demo Project)

Every RBAC & IDOR integration suite MUST test against two distinct projects (`Project A = SPC`, `Project B = OTHER`) with users across all 5 roles:

| Fixture Actor | Role in Project A (`SPC`) | Role in Project B (`OTHER`) | Key Negative Assertions |
| :--- | :--- | :--- | :--- |
| `adminUser` | `ADMIN` | None | Cannot downgrade/remove last `ADMIN`; receives `403/404` on Project B |
| `baUser` | `BA` | None | Cannot create Test Cases/Runs or verify Bugs (`403 PROJECT_FORBIDDEN_ROLE`) |
| `qaUser` | `QA` | None | Cannot create/edit Requirements (`403`); cannot move Bug `OPEN -> FIXED` (`403`) |
| `devUser` | `DEV` | None | Cannot verify/close Bugs (`403`); cannot create Test Runs (`403`) |
| `viewerUser` | `VIEWER` | `ADMIN` | Read-only in Project A (`403` on all `POST`/`PATCH`/`DELETE`); full access ONLY in Project B |

---

## 2. Mandatory FR Coverage Matrix

| FR | Minimum Required Integration / Unit Assertions |
| :--- | :--- |
| **FR-01 Auth** | Argon2id login, Refresh Rotation revokes old token, Reuse of revoked token returns `401 AUTH_TOKEN_REUSED` and revokes entire `family_id` |
| **FR-02 Projects/Counters** | Creator auto-added as `ADMIN`, `409 PROJECT_LAST_ADMIN` guard, 20 concurrent `Promise.all` creates produce `001..020` with zero collisions |
| **FR-03/04 Requirements & Impact** | Snapshot `v1` on create, `409 REQ_VERSION_CONFLICT` on stale `expectedVersion`, atomic update bumps `version` + creates snapshot + flags linked `READY` TCs to `NEEDS_REVIEW` + keeps `DEPRECATED` untouched + full rollback on simulated error with zero SSE |
| **FR-05 Test Cases** | `steps` JSONB `order` normalized `1..N`, cross-project link rejected (`403/404`), `acknowledge-review` sets `READY` and syncs `linked_req_version` |
| **FR-06 Test Runs** | `test_case_snapshot` remains frozen after editing source TC, first result execution moves Run `PLANNED -> IN_PROGRESS`, `409 TR_ALREADY_CLOSED` after `COMPLETED` |
| **FR-07 Bugs & 1-Click** | 1-Click from `FAIL` inherits steps/expected/actual/`test_result_id`/`requirement_id`, `422 BUG_SOURCE_NOT_FAILED` on `PASS`, full State Machine × Role matrix enforced |
| **FR-08 RTM & Dashboard** | Detects `Uncovered`, `Version Drift`, `Active Bugs`; CSV export neutralizes `=`, `+`, `-`, `@` formulas |
| **FR-09 Audit & SSE** | Append-only audit entries on writes; 100 SSE connect/disconnect cycles leave 0 active subscribers, 0 map keys, and 0 heartbeat timers |

---

## 3. Database Isolation & Parallelism Rules

- Integration tests MUST read `process.env.TEST_DATABASE_URL` and assert the database name is NOT `spectrace_dev` or production.
- Use `TRUNCATE TABLE ... RESTART IDENTITY CASCADE` between test cases in `beforeEach`.
- Disable inter-file parallel execution on suites sharing `TEST_DATABASE_URL` (`fileParallelism: false` in `vitest.e2e.config.ts`).
