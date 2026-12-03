# SpecTrace — AI Agent Governance & Project Map

This file is the mandatory entry point for all AI coding agents working on **SpecTrace** (B2B SaaS End-to-End Test Lifecycle & Traceability Platform: `Requirement -> Test Case -> Test Run -> Bug Tracking`).

---

## 1. Project Map (Single Source of Truth)

### Documentation (`docs/`)
- **Product & Business (`docs/01-prd/`):**
  - `docs/01-prd/vision-and-scope.md` — Product vision, personas, MVP vs Phase 2 scope, KPIs.
  - `docs/01-prd/requirements-spec.md` — FR-01..FR-09, NFR-01..NFR-06, Given/When/Then acceptance criteria.
  - `docs/01-prd/rbac-matrix.md` — 5 project-scoped roles (`ADMIN`, `BA`, `QA`, `DEV`, `VIEWER`), Bug transitions, anti-IDOR rules.
  - `docs/01-prd/user-flows.md` — Mermaid sequence & state diagrams for Auth, Impact Analysis, and 1-Click Bug flows.
- **Architecture & Design (`docs/02-architecture/`):**
  - `docs/02-architecture/system-overview.md` — Monorepo boundaries, request pipeline, anti-leak SSE architecture.
  - `docs/02-architecture/database-erd.md` — 13 PostgreSQL tables, 11 enums, JSONB schemas, indexes, anti-N+1 queries.
  - `docs/02-architecture/api-conventions.md` — `/api/v1` endpoints, JSON envelopes, standardized `ErrorCode` registry.
  - `docs/02-architecture/ui-design-system.md` — Dark/Light CSS variables, typography, App Shell, Drawer, Kanban, RTM UX rules.
- **ADRs (`docs/03-adr/`):** `001-use-drizzle-over-prisma.md`, `002-use-sse-for-notifications.md`, `003-monorepo-shared-zod.md`.
- **Operations (`docs/04-operations/`):** `implementation-plan.md`, `local-setup.md`, `deployment-runbook.md`.

### Monorepo Workspaces (Implementation Targets)
- `backend/` (`@spectrace/api`) — NestJS (Fastify adapter), Drizzle ORM, PostgreSQL 16+, `nestjs-zod`, `@nestjs/swagger` (`/api/docs`), `GET /api/health`, Argon2id, JWT, Pino, SSE.
- `frontend/` (`@spectrace/web`) — Next.js App Router, React 19, Tailwind CSS v4, shadcn/ui, TanStack Query v5, TanStack Table v8, Zustand, dnd-kit, Recharts.
- `packages/shared/` (`@spectrace/shared`) — Zod schemas, inferred DTO types, enums, error codes, entity code formatters.
- `packages/config-typescript/` — Shared TypeScript configurations (`tsconfig` presets).
- `docker/` — Dockerfiles and containerization configs.

### Agent Rules, Skills & Workflows (`.agents/`)
- **Rules (Always Enforce):** `.agents/rules/01-architecture.md` through `05-security-and-errors.md`.
- **Skills (Read Before Executing Task Type):** `.agents/skills/<name>/` (`scaffold-feature`, `safe-migration`, `code-review`, `write-tests`) — each structured with `SKILL.md`, `references/`, `scripts/`, `examples/`, and `resources/`.
- **Workflows:** `.agents/workflows/plan-before-code.md`, `.agents/workflows/bug-fix-flow.md`.

---

## 2. Golden Rules (Non-Negotiable)

1. **Contract-First via `@spectrace/shared`:** Update Zod schemas, enums, and `ErrorCode` constants in `packages/shared` BEFORE modifying any API endpoint or Frontend form/hook.
2. **ACID Transactions for Multi-Table Writes:** Wrap every operation touching 2+ tables (e.g., Requirement update + version snapshot + `NEEDS_REVIEW` flagging + audit log; Test Run creation + snapshot freeze; 1-Click Bug creation) in a single `db.transaction()`.
3. **Zero IDOR Tolerance:** Every business resource route MUST live under `/api/v1/projects/:projectId/...`, pass `JwtAuthGuard` + `ProjectRoleGuard`, and scope every repository query with `project_id = :projectId AND deleted_at IS NULL`.
4. **Atomic Entity Codes Only:** Generate `SPC-REQ-XXX`, `SPC-TC-XXX`, `SPC-TR-XXX`, `SPC-BUG-XXX` exclusively via `project_counters` `ON CONFLICT DO UPDATE ... RETURNING last_value` inside the creation transaction. Never use `SELECT MAX(...) + 1`.
5. **Post-Commit Side Effects:** Emit SSE events ONLY AFTER `db.transaction()` resolves. Never emit inside a transaction callback.
6. **UTC Everywhere:** All PostgreSQL timestamps MUST use `TIMESTAMPTZ` stored in UTC. Format dates on the client.
7. **Strict Type Safety & Zero Secrets:** Forbid `any`, `@ts-ignore`, unvalidated JSON casts, and logging passwords/tokens/cookies.
8. **No Fake Passes:** Never skip tests, weaken assertions, or claim completion without running typecheck, lint, and tests after the final edit.
9. **Cookie-Based i18n (`en` ↔ `vi`) & Zero Hardcoded UI Copy:** Frontend MUST use `next-intl` reading the `NEXT_LOCALE` cookie (default `en`, no `/en/` or `/vi/` URL prefixes) with type-safe `IntlMessages`, and MUST NOT hardcode display strings in JSX (always update both `frontend/messages/en.json` and `frontend/messages/vi.json`). Backend MUST NOT translate messages—return standardized `error.code` from `@spectrace/shared` and store `notifications.metadata` (`JSONB`) for client-side localization.

---

## 3. Standard CLI Commands

| Command | Purpose |
| :--- | :--- |
| `pnpm install` | Install workspace dependencies |
| `pnpm dev` | Run `shared` watch, `api` dev server, and `web` Next.js dev server |
| `pnpm build` | Build all packages in Turborepo topological order |
| `pnpm typecheck` | Run `tsc --noEmit` across all workspaces |
| `pnpm lint` | Run Biome lint and formatting checks across all workspaces |
| `pnpm test` | Run Vitest unit and integration suites |
| `pnpm --filter @spectrace/api test:e2e` | Run Supertest API integration suite against `TEST_DATABASE_URL` |
| `pnpm --filter @spectrace/web test:e2e` | Run Playwright end-to-end tests |
| `pnpm --filter @spectrace/api db:generate` | Generate Drizzle SQL migration files from schema changes |
| `pnpm --filter @spectrace/api db:migrate` | Apply pending Drizzle migrations to PostgreSQL |
| `pnpm --filter @spectrace/api db:seed` | Seed idempotent dev/test data (5 RBAC roles + `SPC` project) |

---

## 4. Mandatory Agent Execution Workflow

1. **Read First:** Read relevant `docs/` sections and all applicable `.agents/rules/*.md` files before designing changes.
2. **Plan Before Code:** Follow `.agents/workflows/plan-before-code.md` (or `.agents/workflows/bug-fix-flow.md` for defects) and list exact files to touch.
3. **Implement Vertically & Cleanly:** Keep functions single-purpose, avoid N+1 queries, reuse shared Zod schemas and existing helpers.
4. **Self-Audit:** Run every check in `.agents/skills/code-review/SKILL.md` (IDOR, Race Condition, Partial Update, N+1, Stale Cache, Timezone, SSE Leak).
5. **Verify:** Execute `pnpm typecheck`, `pnpm lint`, and relevant `pnpm test` / `test:e2e` commands after final edits and report exact observed output.
