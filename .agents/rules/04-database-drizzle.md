# Rule 04 — Database & Drizzle ORM Standards

**Scope:** `apps/api/src/db/**` & all `*.repository.ts`  
**Authority:** Mandatory

---

## 1. Naming & Schema Conventions

1. **Strict `snake_case`:** All PostgreSQL table names, column names, enum names, foreign keys, and index names MUST use `snake_case`. Drizzle TypeScript property keys use `camelCase` mapped explicitly to `snake_case` SQL columns (e.g., `createdAt: timestamp("created_at", { withTimezone: true })`).
2. **Primary Keys:** Use `uuid("id").defaultRandom().primaryKey()` on all tables except `project_counters`, which uses composite primary key `(project_id, entity_type)`.
3. **Plural Table Names:** `users`, `refresh_tokens`, `projects`, `project_members`, `project_counters`, `requirements`, `requirement_versions`, `test_cases`, `req_testcase_links`, `test_runs`, `test_results`, `bugs`, `audit_logs`.

---

## 2. Timestamps & UTC Enforcement

1. **Mandatory `TIMESTAMPTZ`:** Every date/time column MUST use `{ withTimezone: true }` (`TIMESTAMPTZ`) in PostgreSQL and default to UTC (`defaultNow()`). NEVER use `TIMESTAMP` without time zone.
2. **UTC Session:** Database pools and Docker PostgreSQL containers MUST run with `TZ=UTC`. Never convert timestamps to local server timezones in API serialization; return ISO-8601 UTC strings (`2026-12-03T11:30:00.000Z`).

---

## 3. Soft Delete & Partial Unique Indexes

1. **Soft-Deletable Tables:** `projects`, `requirements`, `test_cases`, `test_runs`, and `bugs` MUST include `deletedAt: timestamp("deleted_at", { withTimezone: true })`.
2. **Mandatory Read Filter:** Every standard `SELECT` and `UPDATE` on soft-deletable tables MUST include `isNull(table.deletedAt)` unless an explicit admin recovery/audit method requires deleted rows.
3. **Partial Unique Indexes:** Unique constraints on `projects(key)` and entity `(project_id, code)` MUST be declared as Partial Unique Indexes (`WHERE deleted_at IS NULL`) so soft-deleted codes/keys do not block future records if re-created, while active records remain strictly unique.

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

1. **Composite Index Prefix:** Every project-scoped table MUST lead its list/filter indexes with `project_id` (e.g., `(project_id, status, updated_at DESC) WHERE deleted_at IS NULL`).
2. **No Queries Inside Loops:** NEVER execute `await tx.select()` or `await db.update()` inside a `for` / `map` loop over variable-length IDs. Use `inArray(...)`, SQL `JOIN`, `DISTINCT ON`, or batch `INSERT ... VALUES (...)`.
3. **RTM & Dashboard Aggregates:** Fetch Traceability Matrix data using batched queries (`inArray` + `DISTINCT ON` for latest `test_results`) and Dashboard counts using PostgreSQL `COUNT(*) FILTER (WHERE ...)`.
