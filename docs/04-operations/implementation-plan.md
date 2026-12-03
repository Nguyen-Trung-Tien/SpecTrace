# Kế hoạch Triển khai Dự án (Implementation Plan) — SpecTrace

**Phiên bản tài liệu:** 1.0.0  
**Trạng thái:** Approved (Single Source of Truth)  
**Tham chiếu:** [requirements-spec.md](file:///d:/Tools/SpecTrace/docs/01-prd/requirements-spec.md), [database-erd.md](file:///d:/Tools/SpecTrace/docs/02-architecture/database-erd.md), [AGENTS.md](file:///d:/Tools/SpecTrace/AGENTS.md)

---

## 1. Lộ trình Tổng quan (5 Phases)

```mermaid
flowchart LR
    P0["Phase 0: Foundation & Monorepo Setup"] --> P1["Phase 1: Auth, Projects, RBAC & Counters"]
    P1 --> P2["Phase 2: Requirements, Test Cases & Impact Analysis"]
    P2 --> P3["Phase 3: Test Runs, 1-Click Bugs & RTM"]
    P3 --> P4["Phase 4: Real-time SSE, Dashboard & Hardening"]
```

Nguyên tắc thực thi: Mỗi Phase kết thúc bằng một **Definition of Done (DoD)** bắt buộc (pass toàn bộ test, typecheck, lint và self-review 7 lỗi ngầm tại `.agents/skills/code-review/SKILL.md`) trước khi chuyển sang Phase kế tiếp.

---

## 2. Chi tiết Từng Giai đoạn (Phase 0 – Phase 4)

### Phase 0: Foundation, Monorepo, Database & UI Shell
**Mục tiêu:** Thiết lập nền tảng Monorepo chạy được end-to-end từ PostgreSQL 16 lên NestJS Fastify và Next.js App Router với Design System chuẩn.

| Mã Task | Công việc chi tiết | Phụ thuộc | Tầng |
| :--- | :--- | :--- | :--- |
| **P0-01** | Khởi tạo `pnpm-workspace.yaml`, `turbo.json`, root `tsconfig.base.json`, `biome.json` (lint + format) và `husky` pre-commit hook (`lint-staged`, `typecheck`). | - | Monorepo |
| **P0-02** | Thiết lập `packages/shared`: cấu hình build (`tsup` hoặc `tsc`), khai báo toàn bộ Canonical Enums (`project_role`, `requirement_status`, `test_case_status`, `test_run_status`, `test_result_status`, `bug_severity`, `bug_status`, `audit_action`), `ErrorCode` constants và helper format mã thực thể (`formatEntityCode`). | P0-01 | Shared |
| **P0-03** | Thiết lập `docker/docker-compose.yml` cho PostgreSQL 16 (UTC timezone, healthcheck) và cấu hình `backend/` NestJS với Fastify adapter (`@fastify/cookie`, `@fastify/helmet`, `@fastify/cors`), `nestjs-pino` (kèm redaction), `@nestjs/throttler`, `ZodValidationPipe`, `GlobalExceptionFilter`, `ResponseTransformInterceptor`, **OpenAPI/Swagger** (`@nestjs/swagger` + `patchNestJsSwagger()` từ `nestjs-zod` phục vụ tại `/api/docs` ở môi trường `development`/`staging`), và **Health Check** (`GET /api/health` kiểm tra app + `SELECT 1` PostgreSQL, dùng làm `healthcheck` để `frontend` chỉ start khi `backend` sẵn sàng, cùng `/health/live`, `/health/ready`). | P0-01, P0-02 | API |
| **P0-04** | Khai báo toàn bộ 13 bảng & 11 enums trong `backend/src/db/schema/*.ts` bằng Drizzle ORM (bao gồm `TIMESTAMPTZ`, `deleted_at`, `notifications.metadata` `JSONB` nullable cho i18n, Partial Unique Indexes, Composite Indexes) và sinh initial SQL migration (`0000_init.sql`). | P0-02, P0-03 | DB |
| **P0-05** | Thiết lập `frontend/` Next.js (App Router, React 19, TypeScript, Tailwind CSS v4, `shadcn/ui`, `Inter` + `JetBrains Mono`), cài đặt CSS Variables cho Dark Mode (mặc định) & Light Mode, cấu hình **`next-intl` cookie-based (`NEXT_LOCALE`, mặc định `en`, hỗ trợ `en`/`vi`, không URL prefix) + type-safe `IntlMessages`**, khởi tạo `frontend/messages/en.json` & `frontend/messages/vi.json` (namespace cơ bản `common`, `errors`), TanStack Query Provider, Zustand UI store và khung App Shell (Sidebar + Topbar + **Language Switcher `EN / VI`** + Theme Toggle). | P0-01, P0-02 | Web |
| **P0-06** | Thiết lập CI Pipeline cơ bản tại `.github/workflows/ci.yml` tự động chạy trên mỗi `push` / `pull_request` vào nhánh `main`: `pnpm install --frozen-lockfile` → `pnpm lint` → `pnpm typecheck` → `pnpm test` → `pnpm build`. | P0-01 | Ops/CI |

**Definition of Done (DoD) — Phase 0:**
- [ ] `pnpm install`, `pnpm build`, `pnpm typecheck`, `pnpm lint` chạy thành công không lỗi trên toàn Monorepo; `.github/workflows/ci.yml` xanh trên PR/push `main`.
- [ ] `docker compose -f docker/docker-compose.yml up -d` khởi động PostgreSQL 16 thành công; `pnpm db:migrate` áp dụng schema 13 bảng sạch sẽ.
- [ ] `GET /api/health` trả về `200 OK` xác nhận kết nối DB (`SELECT 1`), `GET /api/docs` hiển thị Swagger UI từ Zod schemas ở `development`, và `frontend/` chỉ khởi chạy sau khi `backend` healthy.

---

### Phase 1: Authentication, Projects, RBAC & Atomic Counters
**Mục tiêu:** Hoàn thiện xác thực bảo mật, quản lý Project, phân quyền 5 vai trò chống IDOR và bộ đếm sinh mã nguyên tử.

| Mã Task | Công việc chi tiết | Phụ thuộc | Tầng |
| :--- | :--- | :--- | :--- |
| **P1-01** | Thêm Zod schemas cho Auth (`RegisterSchema`, `LoginSchema`, `UserResponseSchema`) và Projects/Members (`CreateProjectSchema`, `InviteMemberSchema`, `UpdateMemberRoleSchema`) vào `packages/shared`. | Phase 0 | Shared |
| **P1-02** | Triển khai `AuthModule` (`backend/`): Argon2id password hashing, JWT Access Token (15m), Refresh Token Rotation + Reuse Detection (`SHA-256` trong `refresh_tokens` với `family_id`), `HttpOnly` cookie, Rate Limiting riêng cho `/auth/*`, và ghi `audit_logs` `LOGIN`. | P1-01 | API |
| **P1-03** | Triển khai `JwtAuthGuard` và `ProjectRoleGuard` (kiểm tra membership trong `project_members`, kiểm tra `@Roles(...)`, trả `403 PROJECT_ACCESS_DENIED` / `PROJECT_FORBIDDEN_ROLE`). | P1-02 | API |
| **P1-04** | Triển khai `ProjectsModule` & `ProjectCountersService`: CRUD Project (gán creator làm `ADMIN` trong 1 transaction), CRUD Members (chặn mất `ADMIN` cuối → `409 PROJECT_LAST_ADMIN`), và hàm `nextCode(tx, projectId, entityType)` dùng atomic `ON CONFLICT DO UPDATE`. | P1-03 | API |
| **P1-05** | Viết script seed thực tế tại `backend/src/database/seeds/seed.ts`: tạo 5 tài khoản mẫu (`ADMIN`, `BA`, `QA`, `DEV`, `VIEWER`) và 1 Project mẫu **`SPC`** kèm sẵn **10 Requirement**, **20 Test Case** (có sẵn vài cái ở trạng thái `NEEDS_REVIEW`), **2 Test Run** và **5 Bug** trải đều các trạng thái Kanban. | P1-04 | DB/API |
| **P1-06** | Triển khai giao diện Web Auth (`/login`, `/register`) kèm Language Switcher (`EN / VI`) và cụm nút **"Quick Login as Demo Admin / BA / QA / Dev"** (chỉ hiển thị khi `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true`), fetch wrapper tự động refresh token khi nhận `401 AUTH_TOKEN_EXPIRED`, custom Zod error map + error code mapping (`errors.<CODE>`), trang danh sách Project, Project Switcher trên Topbar và trang `Settings -> Members` (quản lý vai trò theo RBAC). Bổ sung đồng bộ key dịch `auth`, `projects`, `errors` vào `en.json` & `vi.json`. | P1-02, P1-04 | Web |
| **P1-07** | Viết Integration Tests (Vitest + Supertest) cho: Refresh Token Rotation & Reuse Detection, ProjectRoleGuard (5 vai trò + cross-project IDOR), Last-Admin protection, và Concurrency test 20+ calls vào `project_counters`. | P1-04 | Tests |

**Definition of Done (DoD) — Phase 1:**
- [ ] Pass 100% test Auth rotation/reuse, RBAC 5 roles, chống IDOR xuyên Project và Concurrency Counter test (0 trùng mã).
- [ ] Trên trình duyệt: đăng nhập, refresh token ngầm khi Access Token hết hạn, chuyển đổi Project và quản lý thành viên hoạt động trơn tru.

---

### Phase 2: Requirements Versioning, Test Cases & Impact Analysis Core
**Mục tiêu:** Hiện thực hóa trái tim nghiệp vụ của SpecTrace: Quản lý Requirement kèm lịch sử phiên bản, Test Case bước JSONB, và tự động gắn cờ `NEEDS_REVIEW` trong một transaction.

| Mã Task | Công việc chi tiết | Phụ thuộc | Tầng |
| :--- | :--- | :--- | :--- |
| **P2-01** | Thêm Zod schemas cho Requirements (`CreateRequirementSchema`, `UpdateRequirementSchema` với `expectedVersion`, `VersionCompareSchema`) và Test Cases (`TestStepSchema`, `CreateTestCaseSchema`, `UpdateTestCaseSchema`, `LinkRequirementSchema`) vào `packages/shared`. | Phase 1 | Shared |
| **P2-02** | Triển khai `AuditLogsModule` (hàm `record(tx, payload)` cho phép các Service khác ghi log ngay bên trong transaction) và endpoint `GET /audit-logs` phân trang. | Phase 1 | API |
| **P2-03** | Triển khai `RequirementsModule`: tạo Requirement (`SPC-REQ-XXX` + snapshot v1), cập nhật nội dung với Optimistic Locking (`409 REQ_VERSION_CONFLICT`), tự động tăng `version`, lưu snapshot `requirement_versions`, **chuyển Test Case liên kết sang `NEEDS_REVIEW` trong cùng 1 PostgreSQL Transaction**, ghi `audit_logs`, và API xem lịch sử + so sánh Diff 2 phiên bản. | P2-01, P2-02 | API |
| **P2-04** | Triển khai `TestCasesModule`: tạo Test Case (`SPC-TC-XXX` + chuẩn hóa `order` mảng `steps` JSONB), liên kết/hủy liên kết với Requirement (kiểm tra chặt cùng `project_id` chống IDOR), và `POST .../acknowledge-review` đồng bộ `NEEDS_REVIEW` → `READY` + cập nhật `linked_req_version`. | P2-01, P2-02 | API |
| **P2-05** | Triển khai `features/requirements` trên Web: TanStack Table danh sách Requirement, Slide-over Drawer soạn thảo Markdown (có preview sanitize `rehype-sanitize`), tab History & Diff Viewer (hiển thị khác biệt v1 vs v2), xử lý UI `REQ_VERSION_CONFLICT`, format timestamps theo locale và bổ sung key dịch namespace `requirements` vào `en.json` & `vi.json`. | P2-03 | Web |
| **P2-06** | Triển khai `features/test-cases` trên Web: TanStack Table + bộ lọc nhanh tab **Impact Queue (`NEEDS_REVIEW`)**, Slide-over Drawer quản lý `steps` kéo-thả bằng `@dnd-kit/core`, gắn/gỡ Requirement liên kết, luồng nút *"Mark as Reviewed (Ready)"* hiển thị kèm Diff của Requirement vừa thay đổi, và bổ sung key dịch namespace `testCases` vào `en.json` & `vi.json`. | P2-04, P2-05 | Web |
| **P2-07** | Viết Integration Tests cho Atomic Impact Analysis (commit gắn cờ toàn bộ TC `READY` và bỏ qua `DEPRECATED`; rollback giả lập lỗi DB đảm bảo không partial update), Optimistic Locking `409`, và Acknowledge Review. | P2-03, P2-04 | Tests |

**Definition of Done (DoD) — Phase 2:**
- [ ] Cập nhật nội dung Requirement tăng version, tạo snapshot, chuyển TC liên kết sang `NEEDS_REVIEW` và ghi `audit_logs` trong cùng 1 transaction (đã test cả happy path lẫn rollback).
- [ ] QA kéo-thả sắp xếp các bước Test Case mượt mà, xem được Diff phiên bản Requirement và xác nhận `Acknowledge Review` đưa TC về `READY`.

---

### Phase 3: Test Runs, 1-Click Bug Tracking & Traceability Matrix
**Mục tiêu:** Hoàn thiện vòng lặp khép kín `Test Run → FAIL → 1-Click Bug → Fix → Verify` và Ma trận truy vết RTM.

| Mã Task | Công việc chi tiết | Phụ thuộc | Tầng |
| :--- | :--- | :--- | :--- |
| **P3-01** | Thêm Zod schemas cho Test Runs (`CreateTestRunSchema`, `UpdateTestResultSchema`), Bugs (`CreateBugSchema`, `CreateBugFromResultSchema`, `TransitionBugSchema` kèm `ALLOWED_BUG_TRANSITIONS` + role map), và Traceability query params vào `packages/shared`. | Phase 2 | Shared |
| **P3-02** | Triển khai `TestRunsModule`: tạo Test Run (`SPC-TR-XXX`) đóng băng `test_case_snapshot` JSONB vào `test_results`, chấm kết quả từng bước (tự động chuyển Run `PLANNED` → `IN_PROGRESS`), và đóng Test Run (`COMPLETED`/`ABORTED` kèm khóa chỉnh sửa `409 TR_ALREADY_CLOSED`). | P3-01 | API |
| **P3-03** | Triển khai `BugsModule`: tạo Bug thủ công (`SPC-BUG-XXX`), endpoint `POST .../test-results/:resultId/create-bug` (kế thừa snapshot steps, expected/actual, environment, `test_result_id`, `requirement_id`; chặn nếu status ≠ `FAIL`), và `PATCH .../transition` kiểm tra 2 lớp State Machine + RBAC. | P3-01, P3-02 | API |
| **P3-04** | Triển khai `TraceabilityModule`: truy vấn Ma trận truy vết bằng tối đa 4 batched queries (không N+1), tính trạng thái Version Drift (`linked_req_version < version`), và endpoint `GET .../traceability/export` xuất CSV đã chống CSV Formula Injection. | P3-01, P3-03 | API |
| **P3-05** | Triển khai `features/test-runs` & `features/bugs` trên Web: màn hình Test Run Execution chấm từng bước (từ `test_case_snapshot`), nút **"Create Bug"** ngay tại dòng `FAIL` mở Slide-over Drawer điền sẵn thông tin, chế độ xem Bug Table + Kanban Board (`@dnd-kit/core`) với Optimistic UI + rollback khi sai quyền/trạng thái, và bổ sung key dịch namespace `testRuns`, `bugs` vào `en.json` & `vi.json`. | P3-02, P3-03 | Web |
| **P3-06** | Triển khai `features/traceability` trên Web: Bảng Ma trận truy vết (cột trái sticky, pill liên kết mở nhanh Drawer, bộ lọc `Uncovered` / `Impacted` / `Failing`, nút Export CSV), và bổ sung key dịch namespace `matrix` vào `en.json` & `vi.json`. | P3-04 | Web |
| **P3-07** | Viết Integration Tests cho: Test Case Snapshot immutability khi TC gốc bị sửa, 1-Click Bug inheritance & validation (`FAIL` only), Bug State Machine × 5 Roles matrix, và RTM anti-N+1 query count + CSV injection escaping. | P3-02, P3-03, P3-04 | Tests |

**Definition of Done (DoD) — Phase 3:**
- [ ] Thực thi Test Run sử dụng snapshot bất biến; tạo Bug 1-Click từ dòng `FAIL` kế thừa đầy đủ bước tái hiện và liên kết ngược về `test_result_id` + `requirement_id`.
- [ ] Kéo-thả Kanban Bug tuân thủ 100% Bug Transition RBAC Matrix; RTM hiển thị chính xác toàn bộ chuỗi `REQ → TC → Latest Result → Open Bugs`.

---

### Phase 4: Real-time SSE, Dashboard Analytics, Command Palette & Hardening
**Mục tiêu:** Hoàn thiện thông báo SSE thời gian thực, Dashboard Recharts, Command Palette (`Ctrl+K`), bộ test E2E Playwright và chuẩn bị Docker Production.

| Mã Task | Công việc chi tiết | Phụ thuộc | Tầng |
| :--- | :--- | :--- | :--- |
| **P4-01** | Triển khai `EventsModule` (SSE Event Bus & `GET /projects/:id/events`): phát sự kiện **sau khi** transaction commit cho `requirement.updated_impact`, `testcase.reviewed`, `testrun.updated`, `bug.created`, `bug.status_changed`; heartbeat 25s; giới hạn 5 connections/user; hàm `cleanup()` idempotent trên `req.raw.on('close')`. | Phase 3 | API |
| **P4-02** | Triển khai `DashboardModule`: SQL aggregate queries (`COUNT(*) FILTER`) tính % Coverage, Test Cases `NEEDS_REVIEW`, Pass Rate, Bug by Severity, và Recent Activity. | Phase 3 | API |
| **P4-03** | Tích hợp SSE Consumer trên Web (`@microsoft/fetch-event-source` + auto-refresh token khi `401`): hiện Toast thông báo đã dịch từ `type` + `metadata` (namespace `notifications` trong `en.json`/`vi.json`), cập nhật đèn trạng thái SSE trên Topbar, badge số lượng `NEEDS_REVIEW` trên Sidebar và tự động `invalidateQueries` các cache liên quan. | P4-01 | Web |
| **P4-04** | Triển khai trang Project Dashboard (KPI Cards + biểu đồ Recharts), trang Audit Logs Viewer (bộ lọc theo entity/action/actor) và Global Command Palette (`Ctrl+K` nhảy nhanh tới mã `SPC-*` hoặc tạo mới thực thể), kèm đầy đủ key dịch vào `en.json` & `vi.json`. | P4-02, P4-03 | Web |
| **P4-05** | Viết bộ kiểm thử **Playwright E2E** cho 3 luồng xương sống: (1) Login & RBAC guard, (2) BA sửa Requirement → QA nhận SSE Toast & Badge `NEEDS_REVIEW` → Review Ready, (3) QA chạy Test Run `FAIL` → Tạo Bug 1-Click → DEV Fix → QA Verify & Close + kiểm tra RTM. | P4-03, P4-04 | Tests |
| **P4-06** | Viết Unit Test kiểm tra rò rỉ bộ nhớ SSE (connect/disconnect 100 lần, xác minh 0 timer/listener treo), tạo `Dockerfile.api`, `Dockerfile.web` (multi-stage `turbo prune`) và kiểm tra chạy thử bản production build cục bộ. | P4-01, P4-05 | Ops/Tests |
| **P4-07** | Hoàn thiện file `README.md` gốc: giới thiệu kiến trúc tổng thể, sơ đồ luồng `Requirement -> Test Case -> Test Run -> Bug`, lệnh khởi chạy 1 bước bằng Docker (`docker compose -f docker/docker-compose.yml up -d`), URL dịch vụ (`/api/docs`, `/api/health`) và bảng tài khoản Demo RBAC. | P4-06 | Docs |

**Definition of Done (DoD) — Phase 4 (Release v1.0 Ready):**
- [ ] Toàn bộ Unit Tests, Integration Tests, và Playwright E2E Tests đều PASS 100%.
- [ ] Không có lỗi TypeScript, Biome lint, hoặc rò rỉ SSE memory sau stress test ngắt kết nối; `.github/workflows/ci.yml` xanh toàn bộ.
- [ ] Benchmark API đạt P95 < 200ms (CRUD) và < 400ms (RTM/Dashboard) trên dữ liệu seed quy mô chuẩn.
- [ ] Docker multi-stage build thành công, `frontend` chờ `backend` healthy qua `GET /api/health`, chạy được qua quy trình trong [deployment-runbook.md](file:///d:/Tools/SpecTrace/docs/04-operations/deployment-runbook.md) và `README.md` gốc đầy đủ hướng dẫn 1 bước.
