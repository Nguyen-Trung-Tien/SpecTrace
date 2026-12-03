# Workflow: Plan Before Code

**Trigger:** Mandatory before implementing any new feature, schema change, refactor, or multi-file modification.

---

## Steps

1. **Locate Authoritative Spec:**
   - Identify the matching section in `docs/01-prd/requirements-spec.md`, `docs/01-prd/rbac-matrix.md`, `docs/02-architecture/database-erd.md`, and `docs/02-architecture/api-conventions.md`.
   - Confirm whether any `.agents/rules/*.md` or `.agents/skills/*/SKILL.md` applies.

2. **Inspect Existing Code Economically:**
   - Search existing symbols and files before reading; read only relevant modules rather than scanning unrelated files.
   - Check `packages/shared` first to see what schemas, enums, and error codes already exist.

3. **Draft Explicit Implementation Plan (Before First File Edit):**
   Output or record a concise plan covering:
   - **Impacted Layers:** Which of `db`, `shared`, `api`, `web`, `tests` will change.
   - **Exact File List:** Every file to create or modify.
   - **Data & Transaction Plan:** Any multi-table writes requiring `db.transaction()`, atomic counters, or post-commit SSE events.
   - **RBAC & Anti-IDOR Plan:** Which `@Roles(...)` and `project_id` checks protect the endpoints.
   - **Cache & UI State Plan:** Which TanStack Query keys must be invalidated and how Loading/Empty/Error states behave.
   - **Verification Commands:** Exact `pnpm typecheck`, `pnpm lint`, and `pnpm test` commands to run after edits.

4. **Execute & Verify:**
   - Implement strictly in contract-first order: `DB Schema/Migration` → `packages/shared` → `backend/` → `frontend/` → `Tests`.
   - Run the 7-point self-review (`.agents/skills/code-review/SKILL.md`).
   - Run all verification commands after the final edit and report observed results honestly.
