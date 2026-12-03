# Migration Review Checklist

Complete before merging any migration PR or running production deployment:

- [ ] Schema changes strictly use `snake_case` and `TIMESTAMPTZ` (UTC).
- [ ] Soft-deletable tables (`projects`, `requirements`, `test_cases`, `test_runs`, `bugs`) use partial unique indexes (`WHERE deleted_at IS NULL`).
- [ ] `pnpm --filter @spectrace/api db:generate` generated the `.sql` file and updated `meta/_journal.json`.
- [ ] `node .agents/skills/safe-migration/scripts/audit-migration-sql.mjs apps/api/src/db/migrations` exited `0`.
- [ ] No unintended `DROP TABLE` / `DROP COLUMN` statements exist (column renames handled properly).
- [ ] New `NOT NULL` columns have constant defaults or use Expand-and-Contract.
- [ ] Tested against both local `spectrace_dev` and clean `spectrace_test` databases (`db:migrate` + `test:e2e`).
- [ ] Production rollout uses pre-migration `pg_dump` backup and `lock_timeout=5000` per `docs/04-operations/deployment-runbook.md`.
