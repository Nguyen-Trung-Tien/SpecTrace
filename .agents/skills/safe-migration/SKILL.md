---
name: safe-migration
description: Safe Drizzle ORM PostgreSQL migration workflow preventing data loss, lock timeouts, and production drift.
---

# Skill: Safe Database Migration (Drizzle ORM + PostgreSQL)

Follow this procedure for every schema change in `apps/api/src/db/schema/`.

---

## Golden Rules
- NEVER run `drizzle-kit push` against Staging or Production databases. Always generate versioned SQL migrations.
- NEVER edit an already-applied migration SQL file (`0000_*.sql`). Create a new forward migration instead.
- Follow the **Expand-and-Contract** pattern for zero-downtime compatibility.

---

## Step 1: Review Schema Diff Against Rules
Before generating SQL, verify in `apps/api/src/db/schema/*.ts`:
1. All table/column/index names use `snake_case`.
2. All date/time columns use `timestamp("...", { withTimezone: true })` (`TIMESTAMPTZ` UTC).
3. Any new unique index on soft-deletable tables includes `WHERE deleted_at IS NULL`.
4. New non-nullable columns on existing populated tables MUST either provide a `DEFAULT` value or be added in two phases (`NULLABLE` -> backfill -> `SET NOT NULL`).

## Step 2: Generate Migration SQL
Run:
```bash
pnpm --filter @spectrace/api db:generate
```

## Step 3: Mandatory SQL Inspection
Open the newly generated file in `apps/api/src/db/migrations/` and inspect EVERY statement:
1. **Check for accidental `DROP TABLE` / `DROP COLUMN`:** Drizzle cannot distinguish a column rename from drop+add unless confirmed interactively. If you intended a rename, use `ALTER TABLE ... RENAME COLUMN ...` instead of `DROP` + `ADD`.
2. **Check `ALTER TYPE` on PostgreSQL Enums:** Verify enum value additions do not break existing rows or require explicit `USING` casts.
3. **Check Index Locking:** On large existing production tables, consider `CREATE INDEX CONCURRENTLY` (outside a single transaction block if needed) or verify `lock_timeout` safeguards in `deployment-runbook.md`.
4. **Verify Constraints:** Confirm `ON DELETE` rules (`CASCADE`, `RESTRICT`, `SET NULL`) match `docs/02-architecture/database-erd.md`.

## Step 4: Test Locally on Dev & Clean Test Databases
1. Apply migration to local dev database:
   ```bash
   pnpm --filter @spectrace/api db:migrate
   ```
2. Test against a fresh test database (verifies clean bootstrap from `0000` to latest):
   ```bash
   pnpm --filter @spectrace/api test:e2e
   ```
3. Confirm `git status` shows both the Drizzle schema changes, the new `.sql` migration file, and updated `meta/_journal.json` committed together.
