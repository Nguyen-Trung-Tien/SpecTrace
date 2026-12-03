# PostgreSQL Lock Levels & Expand-and-Contract Reference

Use this reference when a Drizzle migration touches populated production tables or alters constraints/indexes.

---

## Table of Contents
1. [PostgreSQL DDL Lock Impact](#1-postgresql-ddl-lock-impact)
2. [Zero-Downtime Expand-and-Contract Recipes](#2-zero-downtime-expand-and-contract-recipes)
3. [Soft-Delete Partial Unique Index Rules](#3-soft-delete-partial-unique-index-rules)
4. [Production Lock Safeguards & Rollback Policy](#4-production-lock-safeguards--rollback-policy)

---

## 1. PostgreSQL DDL Lock Impact

| DDL Operation | PostgreSQL Lock Mode | Blocks Reads/Writes? | Safe Pattern |
| :--- | :--- | :--- | :--- |
| `ADD COLUMN ... NULL` | `ACCESS EXCLUSIVE` (instant metadata only) | Microseconds only | Safe directly |
| `ADD COLUMN ... NOT NULL DEFAULT <const>` (PG 11+) | `ACCESS EXCLUSIVE` (instant metadata for non-volatile constant) | Microseconds only | Safe if constant default (never volatile `random()` or function scan) |
| `CREATE INDEX` (non-concurrent) | `SHARE` | Blocks `INSERT`/`UPDATE`/`DELETE` during build | Use `CREATE INDEX CONCURRENTLY` on large populated tables |
| `DROP COLUMN` / `RENAME COLUMN` | `ACCESS EXCLUSIVE` + breaks N-1 API containers | Breaks running code | Use 2-release Expand-and-Contract |
| `ALTER TYPE ... ADD VALUE` | `SHARE UPDATE EXCLUSIVE` | Non-blocking for queries; cannot run inside a multi-statement `BEGIN/COMMIT` block on older setups | Keep enum additions isolated or verify transaction handling |

---

## 2. Zero-Downtime Expand-and-Contract Recipes

### Recipe A: Adding a Non-Null Column Backfilled from Existing Data
1. **Release N (Expand):** Add column as `NULLABLE` -> deploy API writing both old/new logic -> run batched backfill script -> add `NOT NULL` via `CHECK (...) NOT VALID` + `VALIDATE CONSTRAINT`.
2. **Release N+1:** Read exclusively from the new column.

### Recipe B: Renaming or Removing a Column
1. **Release N (Expand):** Add `new_col` (`NULLABLE`) -> backfill -> update `backend/` to write both and read `COALESCE(new_col, old_col)`.
2. **Release N+1 (Contract):** Stop referencing `old_col` in `backend/` -> deploy API -> generate final migration with `ALTER TABLE ... DROP COLUMN old_col`.

---

## 3. Soft-Delete Partial Unique Index Rules

SpecTrace soft-deletable tables (`projects`, `requirements`, `test_cases`, `test_runs`, `bugs`) MUST append `WHERE deleted_at IS NULL` to unique indexes on business identifiers (`key`, `(project_id, code)`):
- Active records remain strictly unique.
- Soft-deleted records do not block future creation or testing fixtures.

---

## 4. Production Lock Safeguards & Rollback Policy

- Run production migrations via a single isolated migration job before rolling out API containers, with:
  `PGOPTIONS="-c lock_timeout=5000 -c statement_timeout=30000"`
- Never write destructive down-migrations in production when new rows may exist; prefer forward-fix migrations or PITR restore (`docs/04-operations/deployment-runbook.md`).
