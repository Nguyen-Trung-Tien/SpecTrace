# SpecTrace

**End-to-End Test Lifecycle & Traceability Platform for B2B Engineering Teams**  
`Requirement → Test Case → Test Run → Bug Tracking → Traceability Matrix`

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle%20ORM-0.45-C5F74F?logo=drizzle&logoColor=black)](https://orm.drizzle.team/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)

[Live Demo](#) · [Swagger API Docs](http://localhost:4000/api/docs) · [Architecture Docs](./docs/02-architecture/system-overview.md)

<!-- Replace with actual walkthrough recording at ./docs/assets/demo.gif -->
![SpecTrace Demo](./docs/assets/demo.gif)

---

## Key Features

### Core Quality Workflow
- **Requirement Versioning & Impact Analysis:** Every edit to requirement content creates an immutable snapshot in `requirement_versions` and automatically flags linked Test Cases as `NEEDS_REVIEW` inside a single PostgreSQL transaction.
- **Structured Test Case Steps (`JSONB`):** Ordered step definitions (`id`, `order`, `action`, `expectedResult`) with preconditions, priority, and direct requirement linkage.
- **Keyboard-First Test Runs & Immutable Snapshots:** Creating a Test Run freezes `test_case_snapshot` and `steps_snapshot` on `test_results` so historical execution evidence remains intact even when Test Cases evolve.
- **Closed-Loop Bug Tracking & State Machine Kanban:** 1-click bug creation from failed `test_results` with pre-filled trace links (`requirementId`, `testCaseId`, `testResultId`), plus an `@dnd-kit` Kanban board enforcing role-guarded transitions (`OPEN → IN_PROGRESS → FIXED → VERIFIED → CLOSED`).
- **Requirements Traceability Matrix (RTM):** Zero-N+1 matrix mapping Requirements → Test Cases → Latest Run Results → Linked Bugs, with coverage metrics and CSV export.

### Workspace & UX
- **5-Role Project-Scoped RBAC:** `ADMIN`, `BA`, `QA`, `DEV`, and `VIEWER` enforced on `/api/v1/projects/:projectId/...` with strict anti-IDOR scoping (`project_id = :projectId AND deleted_at IS NULL`).
- **Cookie-Based i18n (`EN` / `VI`):** Powered by `next-intl` reading the `NEXT_LOCALE` cookie (no URL locale prefixes), keeping backend error codes and `notifications.metadata` language-agnostic.
- **Dark & Light Themes:** Semantic CSS design tokens for extended QA execution sessions.
- **Command Palette (`Ctrl+K` / `Cmd+K`):** Instant cross-entity search across Requirements, Test Cases, Test Runs, and Bugs powered by `cmdk`.
- **Fixed App Shell & Realtime Notifications:** Persistent sidebar/header layout with Server-Sent Events (SSE) notifications via `@microsoft/fetch-event-source`.

---

## Architecture & Engineering Highlights

SpecTrace is structured as a **pnpm + Turborepo** monorepo enforcing contract-first boundaries via `@spectrace/shared`:

```mermaid
flowchart LR
    Web["frontend/ (@spectrace/web)<br/>Next.js 15 App Router · React 19"]
    Api["backend/ (@spectrace/api)<br/>NestJS 11 + Fastify · Drizzle ORM"]
    Shared["packages/shared (@spectrace/shared)<br/>Zod Schemas · Enums · ErrorCodes"]
    Db[("PostgreSQL 16<br/>pg_trgm · TIMESTAMPTZ")]

    Web -->|"REST + Bearer JWT / HttpOnly Cookie"| Api
    Api -->|"SSE text/event-stream"| Web
    Shared -.->|"Contract-First Types & Validation"| Web
    Shared -.->|"nestjs-zod DTOs & ErrorCodes"| Api
    Api -->|"ACID Transactions + pg Pool"| Db
```

### Production-Grade Mechanisms
- **Atomic Entity Counters (`project_counters`):** Generates `SPC-REQ-XXX`, `SPC-TC-XXX`, `SPC-TR-XXX`, and `SPC-BUG-XXX` via `INSERT ... ON CONFLICT DO UPDATE ... RETURNING last_value` inside the creation transaction—eliminating race conditions without `MAX() + 1`.
- **Optimistic Locking (`409 Conflict`):** Concurrent edits to Requirements (`REQ_VERSION_CONFLICT`) and Bugs (`RESOURCE_CONFLICT`) validate `expectedVersion` before committing updates.
- **Refresh Token Mutex & Rotation:** Frontend `refreshSessionWithMutex()` deduplicates concurrent `401` refresh calls into a single in-flight promise, paired with backend Argon2id hashing and refresh token reuse detection.
- **`pg_trgm` Trigram & Prefix Search:** Command Palette queries combine PostgreSQL `pg_trgm` similarity matching with partial B-tree code prefix indexes for sub-50ms lookups.
- **Memory-Safe SSE Broker:** `SseBrokerService` enforces `MAX_SSE_CONNECTIONS_PER_USER = 5`, `25s` keep-alive heartbeats, idempotent socket cleanup, and `OnModuleDestroy` teardown—emitting events only after `db.transaction()` resolves.
- **`UUIDv7` & Partial Unique Indexes:** Time-ordered `uuidv7` primary keys paired with soft-delete-aware partial unique indexes (`WHERE deleted_at IS NULL`) so archived entity codes or emails can be safely reused.

---

## Tech Stack & Project Structure

| Layer | Technologies |
| :--- | :--- |
| **Monorepo & Tooling** | pnpm `9.15`, Turborepo `2.4`, TypeScript `5.8`, Biome `1.9`, Vitest `3.1` |
| **Backend (`@spectrace/api`)** | NestJS `11`, Fastify `5`, Drizzle ORM `0.45`, `nestjs-zod`, `@nestjs/swagger`, Argon2id, Pino |
| **Frontend (`@spectrace/web`)** | Next.js `15`, React `19`, Tailwind CSS v4, TanStack Query v5, TanStack Table v8, Zustand `5`, `@dnd-kit`, `cmdk`, Recharts, `next-intl` |
| **Shared (`@spectrace/shared`)** | Zod `3.24`, shared DTO schemas, enums, `ErrorCode` registry, entity code formatters |
| **Database & Infra** | PostgreSQL `16` (`postgres:16-alpine` + `pg_trgm`), Docker & Docker Compose |

```text
SpecTrace/
├── .agents/                    # AI agent governance rules, skills, and workflows
├── backend/                    # @spectrace/api — NestJS 11 + Fastify + Drizzle ORM
│   ├── src/
│   │   ├── common/             # Decorators, AppException, filters, interceptors
│   │   ├── config/             # Zod environment validation (env.schema.ts)
│   │   ├── database/           # Drizzle schema, SQL migrations, migrate.ts, seeds/
│   │   ├── health/             # GET /api/health endpoint
│   │   └── modules/            # auth, projects, requirements, test-cases, test-runs,
│   │                           # bugs, traceability, notifications (SSE), search, counters, audit-logs
│   ├── test/                   # Integration / E2E test suites
│   └── Dockerfile
├── docker/
│   └── docker-compose.yml      # Full-stack Compose (postgres, postgres-test, migrate, backend, frontend)
├── docs/
│   ├── 01-prd/                 # Vision, requirements spec, RBAC matrix, user flows
│   ├── 02-architecture/        # System overview, database ERD, API conventions, UI design system
│   ├── 03-adr/                 # Architecture Decision Records (Drizzle, SSE, Shared Zod)
│   └── 04-operations/          # Implementation plan, local setup, deployment runbook
├── frontend/                   # @spectrace/web — Next.js 15 App Router + React 19
│   ├── messages/               # Cookie-based i18n dictionaries (en.json, vi.json)
│   ├── src/
│   │   ├── app/                # (auth) and (dashboard) App Router routes
│   │   ├── components/         # Layout shell, providers, shared & UI primitives
│   │   ├── features/           # requirements, test-cases, test-runs, bugs, traceability, search, notifications, audit-logs
│   │   ├── i18n/               # next-intl request & cookie config
│   │   ├── lib/                # api-client.ts (refresh mutex), env validation, helpers
│   │   └── stores/             # Zustand auth store
│   └── Dockerfile
├── packages/
│   ├── config-typescript/      # Shared tsconfig presets (base, nestjs, nextjs)
│   └── shared/                 # @spectrace/shared — Zod contracts, enums, ErrorCode
├── .env.example                # Docker PostgreSQL environment template
├── AGENTS.md                   # Repository-wide AI agent governance & project map
├── biome.json                  # Biome lint & formatting configuration
├── package.json                # Root workspace scripts
├── pnpm-workspace.yaml
└── turbo.json
```

---

## Quick Start

### Option 1: Full-Stack Docker Compose (Recommended)

Starts PostgreSQL 16, runs Drizzle migrations and the `SPC` demo seed, and boots both the NestJS backend and Next.js frontend:

```bash
docker compose -f docker/docker-compose.yml up -d --build
```

To stop and remove containers:

```bash
docker compose -f docker/docker-compose.yml down
```

### Option 2: Local Development

**Prerequisites:** Node.js `>=22.11.0`, pnpm `>=9.12.0`, and Docker.

1. **Install dependencies:**
   ```bash
   pnpm install
   ```

2. **Start PostgreSQL containers (dev + test):**
   ```bash
   docker compose -f docker/docker-compose.yml up -d postgres postgres-test
   ```

3. **Configure environment files:**
   ```bash
   cp .env.example .env
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env.local
   ```
   > On Windows PowerShell, use `Copy-Item` instead of `cp`.

4. **Run database migrations and seed demo data:**
   ```bash
   pnpm db:migrate
   pnpm db:seed
   ```

5. **Start all workspaces in watch mode:**
   ```bash
   pnpm dev
   ```

### Service URLs

| Service | URL | Notes |
| :--- | :--- | :--- |
| **Web Application** | `http://localhost:3000` | Next.js 15 App Router UI |
| **Backend API Base** | `http://localhost:4000/api/v1` | Versioned REST + SSE endpoints |
| **Swagger API Docs** | `http://localhost:4000/api/docs` | Enabled when `NODE_ENV !== "production"` |
| **Health Check** | `http://localhost:4000/api/health` | Database & service readiness probe |

---

## Demo Accounts

The idempotent seed script ([seed.ts](./backend/src/database/seeds/seed.ts)) provisions the **`SPC` (`SpecTrace Core`)** demo project with 10 Requirements, 20 Test Cases (including `NEEDS_REVIEW` items), 2 Test Runs, and 5 Bugs.

Default password for all demo accounts (overridable via `DEMO_SEED_PASSWORD`): **`Demo@123456`**

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| `ADMIN` | `admin@spectrace.dev` | `Demo@123456` | Full project, member, requirement, QA, and bug management |
| `BA` | `ba@spectrace.dev` | `Demo@123456` | Create/update Requirements & trigger `NEEDS_REVIEW` impact analysis |
| `QA` | `qa@spectrace.dev` | `Demo@123456` | Author Test Cases, execute Test Runs, 1-click Bug creation, verify fixes |
| `DEV` | `dev@spectrace.dev` | `Demo@123456` | Triage and fix Bugs (`OPEN → IN_PROGRESS → FIXED`) |

---

## Available Scripts

Root commands defined in [package.json](./package.json):

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Run `shared`, `backend`, and `frontend` in development mode via Turborepo |
| `pnpm build` | Build all packages in topological order |
| `pnpm typecheck` | Run `tsc --noEmit` across all workspaces |
| `pnpm lint` | Run Biome lint and formatting checks |
| `pnpm lint:fix` | Auto-fix Biome lint and formatting issues |
| `pnpm test` | Run Vitest unit and integration suites across workspaces |
| `pnpm db:generate` | Generate Drizzle SQL migrations from schema changes |
| `pnpm db:migrate` | Apply pending Drizzle migrations to PostgreSQL |
| `pnpm db:seed` | Seed the `SPC` demo workspace and RBAC accounts |
| `pnpm --filter @spectrace/api test:e2e` | Run backend Supertest/Vitest E2E suite against `TEST_DATABASE_URL` |

---

## Documentation

- **Product & Requirements**
  - [Vision & Scope](./docs/01-prd/vision-and-scope.md)
  - [Requirements Specification](./docs/01-prd/requirements-spec.md)
  - [RBAC Matrix](./docs/01-prd/rbac-matrix.md)
  - [User Flows](./docs/01-prd/user-flows.md)
- **Architecture & Design**
  - [System Overview](./docs/02-architecture/system-overview.md)
  - [Database ERD](./docs/02-architecture/database-erd.md)
  - [API Conventions](./docs/02-architecture/api-conventions.md)
  - [UI Design System](./docs/02-architecture/ui-design-system.md)
- **Architecture Decision Records (ADRs)**
  - [ADR 001: Use Drizzle ORM over Prisma](./docs/03-adr/001-use-drizzle-over-prisma.md)
  - [ADR 002: Use SSE for Notifications](./docs/03-adr/002-use-sse-for-notifications.md)
  - [ADR 003: Monorepo Shared Zod Contracts](./docs/03-adr/003-monorepo-shared-zod.md)
- **Operations**
  - [Implementation Plan](./docs/04-operations/implementation-plan.md)
  - [Local Setup Guide](./docs/04-operations/local-setup.md)
  - [Deployment Runbook](./docs/04-operations/deployment-runbook.md)
