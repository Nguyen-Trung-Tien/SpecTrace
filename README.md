# SpecTrace

**SpecTrace** is a B2B SaaS End-to-End Test Lifecycle & Traceability Platform (`Requirement → Test Case → Test Run → Bug Tracking → Traceability Matrix`).

---

## Architecture Overview

SpecTrace is organized as a **pnpm + Turborepo** monorepo with strict contract-first boundaries:

```mermaid
flowchart LR
    Web["Next.js 15 App Router (@spectrace/web)"] -->|REST + Bearer JWT / HttpOnly Cookie| Api["NestJS 11 + Fastify (@spectrace/api)"]
    Api -->|SSE text/event-stream| Web
    Shared["Zod Contracts & ErrorCodes (@spectrace/shared)"] -.-> Web
    Shared -.-> Api
    Api -->|Drizzle ORM + pg Pool| Db[("PostgreSQL 16 + pg_trgm")]
```

### Workspaces
- **`packages/shared` (`@spectrace/shared`)**: Single source of truth for Zod schemas, enums, standardized `ErrorCode` constants, and entity code helpers.
- **`backend/` (`@spectrace/api`)**: NestJS 11 (Fastify adapter), Drizzle ORM, Argon2id + JWT rotation with reuse detection, atomic `project_counters`, transactional `audit_logs`, `pg_trgm` Command Palette search, Zero-N+1 Traceability Matrix & Dashboard aggregates, and SSE Broker with per-user limits & graceful shutdown.
- **`frontend/` (`@spectrace/web`)**: Next.js 15 App Router, React 19, Tailwind CSS v4, TanStack Query v5, Recharts, `cmdk` (`Ctrl+K` / `Cmd+K`), `@dnd-kit` Bug Kanban, and `@microsoft/fetch-event-source` realtime notifications.

---

## Quick Start (1-Step Docker Compose)

Run the entire stack (PostgreSQL 16, Drizzle migration + demo seed, NestJS API with `/api/health`, and Next.js standalone frontend):

```bash
docker compose -f docker/docker-compose.yml up -d --build
```

Once healthy:
- **Frontend UI:** http://localhost:3000
- **Backend Health:** http://localhost:4000/api/health
- **Backend API Base:** http://localhost:4000/api/v1

To stop and remove containers:

```bash
docker compose -f docker/docker-compose.yml down
```

---

## Demo Accounts

The `migrate` service automatically seeds the `SPC` demo project (10 Requirements, 20 Test Cases, 2 Test Runs, 5 Bugs) with the following accounts (default password: `Demo@123456`):

| Role | Email | Password | Permissions |
| :--- | :--- | :--- | :--- |
| `ADMIN` | `admin@spectrace.dev` | `Demo@123456` | Full project, member, requirement, QA, and bug management |
| `BA` | `ba@spectrace.dev` | `Demo@123456` | Create/update Requirements (triggers `NEEDS_REVIEW` impact) |
| `QA` | `qa@spectrace.dev` | `Demo@123456` | Manage Test Cases, execute Test Runs, 1-Click Bug creation, verify fixes |
| `DEV` | `dev@spectrace.dev` | `Demo@123456` | Work on Bugs (`OPEN → IN_PROGRESS → FIXED`) |

---

## Local Development Commands

```bash
pnpm install
docker compose -f docker/docker-compose.yml up -d postgres postgres-test
pnpm db:migrate
pnpm db:seed
pnpm dev
```

### Quality Gates

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```
