# Rule 04 — Database & Drizzle ORM Standards

**Scope:** `backend/src/db/**` & all `*.repository.ts`  
**Authority:** Mandatory

---

## 1. Naming & Schema Conventions

1. **Strict `snake_case`:** All PostgreSQL table names, column names, enum names, foreign keys, and index names MUST use `snake_case`. Drizzle TypeScript property keys use `camelCase` mapped explicitly to `snake_case` SQL columns (e.g., `createdAt: timestamp("created_at", { withTimezone: true })`).
2. **Primary Keys (`UUIDv7`):** All 14 tables MUST use **`UUIDv7`** for their `id` primary key (e.g., `uuid("id").$defaultFn(() => uuidv7()).primaryKey()`) to prevent B-Tree index fragmentation (`UUIDv4`) and IDOR/scale enumeration (`SERIAL`). The ONLY exception is `project_counters`, which uses composite primary key `(project_id, entity_type)` solely for generating human-readable display codes (`SPC-REQ-001`, `SPC-TC-001`, `SPC-TR-001`, `SPC-BUG-001`).
3. **Plural Table Names (14 Tables):** `users`, `refresh_tokens`, `projects`, `project_members`, `project_counters`, `requirements`, `requirement_versions`, `test_cases`, `req_testcase_links`, `test_runs`, `test_results`, `bugs`, `audit_logs`, `notifications`.

---

## 2. Timestamps & UTC Enforcement

1. **Mandatory `TIMESTAMPTZ`:** Every date/time column MUST use `{ withTimezone: true }` (`TIMESTAMPTZ`) in PostgreSQL and default to UTC (`defaultNow()`). NEVER use `TIMESTAMP` without time zone.
2. **UTC Session:** Database pools and Docker PostgreSQL containers MUST run with `TZ=UTC`. Never convert timestamps to local server timezones in API serialization; return ISO-8601 UTC strings (`2026-12-03T11:30:00.000Z`).

---

## 3. Soft Delete & Partial Unique Indexes

1. **Soft-Deletable Tables:** `users`, `projects`, `requirements`, `test_cases`, `test_runs`, and `bugs` MUST include `deletedAt: timestamp("deleted_at", { withTimezone: true })`.
2. **Mandatory Read Filter:** Every standard `SELECT` and `UPDATE` on soft-deletable tables MUST include `isNull(table.deletedAt)` unless an explicit admin recovery/audit method requires deleted rows.
3. **Partial Unique Indexes:** Every unique constraint on a soft-deletable table — especially `users(email)`, `projects(key)`, and entity `(project_id, code)` — MUST be declared as a PostgreSQL Partial Unique Index (`WHERE deleted_at IS NULL`) so soft-deleted records never block future registrations or re-created codes, while active records remain strictly unique.
4. **Referential Integrity & `ON DELETE` Policy (No Reckless `CASCADE`):**
   - **FORBIDDEN `ON DELETE CASCADE` on Historical Tables:** NEVER use `ON DELETE CASCADE` where deleting a parent would destroy historical/audit data (`bugs`, `audit_logs`, `test_results.test_case_id`).
   - `bugs.test_result_id` MUST be nullable with `onDelete: "set null"` (supports standalone bugs and preserves bugs if a Test Run is deleted).
   - `audit_logs.actor_id` MUST be nullable with `onDelete: "set null"` (preserves audit history if a User is deleted).
   - `test_results.executed_by` MUST be nullable with `onDelete: "set null"`.

---

## 4. Atomic Counters & JSONB Rules

1. **Atomic Counter Upsert:** Generate codes (`REQ`, `TC`, `TR`, `BUG`) ONLY via:
   ```ts
   const [counter] = await tx
     .insert(projectCounters)
     .values({ projectId, entityType, lastValue: 1, updatedAt: new Date() })
     .onConflictDoUpdate({
       target: [projectCounters.projectId, projectCounters.entityType],
       set: {
         lastValue: sql`${projectCounters.lastValue} + 1`,
         updatedAt: new Date(),
       },
     })
     .returning({ lastValue: projectCounters.lastValue });
   ```
   Always run this inside the same `tx` as the entity `INSERT`. If the entity insert fails, the counter rolls back automatically with zero gaps.
2. **Typed & Validated JSONB:** Annotate JSONB columns with `.$type<T>()` matching `@spectrace/shared` types (`TestStep[]`, `TestCaseSnapshot`, `StepResult[]`, `AuditDiff`). Validate payloads with Zod before writing to the database.

---

## 5. Indexing & Anti-N+1 Discipline

1. **Composite Index Prefix & `pg_trgm` Search:**
   - Enable `pg_trgm` (`CREATE EXTENSION IF NOT EXISTS pg_trgm;`) in the initial migration (`0000_init.sql`).
   - Every project-scoped table MUST lead its list/filter indexes with `project_id` (e.g., `(project_id, status, updated_at DESC) WHERE deleted_at IS NULL`).
   - Maintain `GIN (title gin_trgm_ops)` and `BTREE (code) WHERE deleted_at IS NULL` indexes on `requirements`, `test_cases`, and `bugs` for Command Palette (`Ctrl+K`) search.
2. **Optimistic Locking in `UPDATE ... WHERE`:** Updates to `requirements`, `test_cases`, and `bugs` MUST include `eq(table.version, expectedVersion)` (or `updatedAt`) in the `WHERE` clause and return `null` when 0 rows match so the Service throws `409 RESOURCE_CONFLICT`.
3. **Pool Timeouts:** Configure `pg.Pool` connection/idle timeouts so `enableShutdownHooks()` closes DB connections cleanly on `SIGTERM`.
4. **No Queries Inside Loops:** NEVER execute `await tx.select()` or `await db.update()` inside a `for` / `map` loop over variable-length IDs. Use `inArray(...)`, SQL `JOIN`, `DISTINCT ON`, or batch `INSERT ... VALUES (...)`.
5. **RTM & Dashboard Aggregates:** Fetch Traceability Matrix data using batched queries (`inArray` + `DISTINCT ON` for latest `test_results`) and Dashboard counts using PostgreSQL `COUNT(*) FILTER (WHERE ...)`.
