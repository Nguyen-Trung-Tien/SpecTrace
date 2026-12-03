---
name: safe-migration
description: Generate, audit, and apply Drizzle ORM PostgreSQL migrations safely without data loss, lock timeouts, or schema drift. Use when modifying apps/api/src/db/schema/ or generating SQL migrations. Not for application query logic (use scaffold-feature).
---

# Safe Migration

Protect PostgreSQL 16+ schema evolution in SpecTrace using versioned Drizzle SQL migrations, automated SQL safety checks, and zero-downtime Expand-and-Contract discipline.

## Progressive Disclosure Map

| Need | Resource |
| :--- | :--- |
| PostgreSQL lock levels, Expand-and-Contract patterns & rollback policy | [references/postgres-lock-and-expand-contract.md](references/postgres-lock-and-expand-contract.md) |
| Safe vs destructive SQL migration examples | [examples/safe-vs-unsafe-migrations.md](examples/safe-vs-unsafe-migrations.md) |
| Pre-merge and pre-production migration sign-off checklist | [resources/migration-review-checklist.md](resources/migration-review-checklist.md) |
| Automated SQL safety scanner (`--help` supported) | `scripts/audit-migration-sql.mjs` |

## State Check Before Starting

1. Confirm `apps/api/src/db/schema/` matches conventions in `.agents/rules/04-database-drizzle.md` (`snake_case`, `TIMESTAMPTZ` UTC, `WHERE deleted_at IS NULL` partial unique indexes).
2. Confirm no previously applied migration files (`0000_*.sql`) were edited directly.

## Workflow

1. **Validate Schema Rules:** Verify every new timestamp column uses `{ withTimezone: true }` and every new non-null column on an existing populated table supplies a `DEFAULT` or uses a two-phase nullable expand migration.
2. **Generate Versioned SQL:**
   ```bash
   pnpm --filter @spectrace/api db:generate
   ```
   NEVER run `drizzle-kit push` against Staging or Production.
3. **Run Automated SQL Safety Audit:**
   ```bash
   node .agents/skills/safe-migration/scripts/audit-migration-sql.mjs apps/api/src/db/migrations
   ```
   - Inspect every `ERROR` (such as `DROP COLUMN`, `DROP TABLE`, bare `TIMESTAMP`, `NOT NULL` without `DEFAULT`) and every `WARN` (missing `WHERE deleted_at IS NULL` on soft-deletable unique indexes).
   - For Expand-and-Contract recipes when renaming or removing columns, read [references/postgres-lock-and-expand-contract.md](references/postgres-lock-and-expand-contract.md).
4. **Apply & Verify on Local and Clean Test DBs:**
   ```bash
   pnpm --filter @spectrace/api db:migrate
   pnpm --filter @spectrace/api test:e2e
   ```

## Failure Modes & Recovery

- **Drizzle generates `DROP` + `ADD` for a renamed column:** Cancel or rewrite the generated SQL to `ALTER TABLE ... RENAME COLUMN ...` (or follow Expand-and-Contract across two releases).
- **Lock timeout during production deploy:** Ensure `PGOPTIONS="-c lock_timeout=5000 -c statement_timeout=30000"` is set per `docs/04-operations/deployment-runbook.md` and use `CREATE INDEX CONCURRENTLY` for large populated tables.

## Validation Loop

Re-run `audit-migration-sql.mjs` and `db:migrate` + `test:e2e` after any SQL edit until exit code is `0` with zero unresolved `ERROR` findings.

## Output Format

Report:
1. **Migration File Generated** (filename + summary of DDL statements).
2. **SQL Audit Output** (`audit-migration-sql.mjs` status and any justified warnings).
3. **Verification Results** (`db:migrate` and clean test DB run).
