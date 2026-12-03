# Examples: Safe vs Unsafe Drizzle PostgreSQL Migrations

---

## 1. Happy Path: Soft-Deletable Table with `TIMESTAMPTZ` & Partial Unique Index

```sql
CREATE TABLE IF NOT EXISTS "requirements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "code" varchar(32) NOT NULL,
  "title" varchar(255) NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "deleted_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX "uidx_req_project_code_active"
  ON "requirements" ("project_id", "code")
  WHERE deleted_at IS NULL;
```

---

## 2. Safe Expand Migration: Adding a Backfilled Column Without Locking

```sql
-- Release N (Expand): safe on populated tables
ALTER TABLE "test_cases" ADD COLUMN "estimated_minutes" integer;
-- Optional constant default:
-- ALTER TABLE "test_cases" ADD COLUMN "is_automated" boolean NOT NULL DEFAULT false;
```

---

## 3. Anti-Pattern vs Fixed Migration

### Unsafe (Fails `audit-migration-sql.mjs`)
```sql
-- BAD: bare TIMESTAMP loses UTC awareness
ALTER TABLE "bugs" ADD COLUMN "triaged_at" timestamp;
-- BAD: NOT NULL without DEFAULT fails when rows exist
ALTER TABLE "bugs" ADD COLUMN "triage_note" text NOT NULL;
-- BAD: drops data before old API instances stop reading it
ALTER TABLE "bugs" DROP COLUMN "legacy_priority";
```

### Safe Replacement
```sql
-- GOOD: TIMESTAMPTZ in UTC
ALTER TABLE "bugs" ADD COLUMN "triaged_at" timestamptz;
-- GOOD: DEFAULT provided or nullable first
ALTER TABLE "bugs" ADD COLUMN "triage_note" text NOT NULL DEFAULT '';
-- GOOD: defer DROP COLUMN until Release N+1 after API code no longer references legacy_priority
```
