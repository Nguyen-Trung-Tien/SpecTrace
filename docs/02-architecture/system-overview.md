# Tổng quan Kiến trúc Hệ thống (System Architecture Overview) — SpecTrace

**Phiên bản tài liệu:** 1.0.0  
**Trạng thái:** Approved (Single Source of Truth)  
**Tham chiếu:** [database-erd.md](file:///d:/Tools/SpecTrace/docs/02-architecture/database-erd.md), [api-conventions.md](file:///d:/Tools/SpecTrace/docs/02-architecture/api-conventions.md), [002-use-sse-for-notifications.md](file:///d:/Tools/SpecTrace/docs/03-adr/002-use-sse-for-notifications.md)

---

## 1. Kiến trúc Tổng thể (High-Level System Architecture)

SpecTrace được thiết kế theo kiến trúc **Modular Monolith Backend (NestJS + Fastify)** kết hợp **Next.js App Router Frontend** trong một **pnpm + Turborepo Monorepo**, chia sẻ hợp đồng kiểu dữ liệu và validation qua package nội bộ `@spectrace/shared`.

```mermaid
flowchart TB
    subgraph Client["Trinh duyet Nguoi dung"]
        NEXT_CLIENT["Next.js Client Components (TanStack Query v5, Zustand, dnd-kit, Recharts)"]
        SSE_CLIENT["SSE Consumer (fetch-event-source + Auto Invalidate)"]
    end

    subgraph WebServer["apps/web (Next.js App Router - SSR & Static Shell)"]
        NEXT_RSC["React Server Components & Middleware"]
    end

    subgraph SharedPkg["packages/shared (@spectrace/shared)"]
        ZOD["Zod Schemas, DTO Types, Enums, Error Codes, Code Formatters"]
    end

    subgraph ApiServer["apps/api (NestJS + Fastify Adapter)"]
        PLUGINS["Fastify Helmet, CORS, Cookie, Pino Logger, ThrottlerGuard"]
        GUARDS["JwtAuthGuard & ProjectRoleGuard (Anti-IDOR)"]
        PIPE["ZodValidationPipe (nestjs-zod)"]
        CTRL["Controllers (HTTP Layer)"]
        SVC["Services (Business Logic & ACID Transactions)"]
        REPO["Repositories (Drizzle ORM - Scoped by project_id)"]
        SSE_BUS["SSE Event Bus (In-Memory Map + Heartbeat Cleanup)"]
        FILTER["GlobalExceptionFilter & ResponseTransformInterceptor"]
    end

    subgraph DataLayer["Data & Persistence"]
        PG[("PostgreSQL 16+ (ACID, JSONB, TIMESTAMPTZ, Partial Indexes)")]
    end

    NEXT_CLIENT -->|"HTTPS REST /api/v1/*"| PLUGINS
    SSE_CLIENT -->|"GET /api/v1/projects/:id/events (SSE Stream)"| PLUGINS
    NEXT_RSC -->|"Internal / Server Fetch"| PLUGINS

    PLUGINS --> GUARDS --> PIPE --> CTRL --> SVC
    SVC --> REPO --> PG
    SVC -->|"Post-Commit Emit"| SSE_BUS
    SSE_BUS -->|"text/event-stream"| SSE_CLIENT
    CTRL --> FILTER

    WebServer -.->|"Workspace Import"| SharedPkg
    ApiServer -.->|"Workspace Import"| SharedPkg
```

---

## 2. Cấu trúc Monorepo & Ranh giới Module

### 2.1. Sơ đồ phụ thuộc Package (`Monorepo Dependency Graph`)

```mermaid
flowchart LR
    WEB["apps/web (@spectrace/web)"] -->|"imports"| SHARED["packages/shared (@spectrace/shared)"]
    API["apps/api (@spectrace/api)"] -->|"imports"| SHARED
    WEB -.->|"CAM TUYET DOI (Forbidden)"| API
    API -.->|"CAM TUYET DOI (Forbidden)"| WEB
```

### 2.2. Cấu trúc Thư mục Chuẩn

```text
spectrace/
├── AGENTS.md
├── .agents/
│   ├── rules/                  # Quy tac bat buoc cho AI Agent (arch, nestjs, nextjs, drizzle, security)
│   ├── skills/                 # Quy trinh tac vu (scaffold-feature, safe-migration, code-review, write-tests)
│   └── workflows/              # Quy trinh van hanh (plan-before-code, bug-fix-flow)
├── docs/                       # Bo tai lieu thiet ke Single Source of Truth
├── apps/
│   ├── api/                    # NestJS + Fastify Backend
│   │   ├── src/
│   │   │   ├── common/         # Guards, Filters, Interceptors, Decorators, Pino, ZodPipe
│   │   │   ├── db/             # Drizzle client, schema/*.ts, migrations/, seed.ts
│   │   │   ├── modules/
│   │   │   │   ├── auth/       # Login, Register, Refresh Rotation, Argon2id
│   │   │   │   ├── projects/   # Project CRUD, Members, Atomic Counters
│   │   │   │   ├── requirements/ # Requirement CRUD, Versioning, Diff, Impact Analysis
│   │   │   │   ├── test-cases/ # Test Case CRUD, JSONB Steps, Req Links, Acknowledge Review
│   │   │   │   ├── test-runs/  # Test Run CRUD, Snapshot Freeze, Execution Results
│   │   │   │   ├── bugs/       # Bug CRUD, 1-Click Creation, State Machine Transitions
│   │   │   │   ├── traceability/ # RTM Aggregates, Dashboard Metrics, CSV Export
│   │   │   │   ├── audit-logs/ # Immutable Audit Writer & Reader
│   │   │   │   └── events/     # SSE Stream Controller & Event Bus Service
│   │   │   ├── app.module.ts
│   │   │   └── main.ts
│   │   └── test/               # Integration & Supertest E2E
│   └── web/                    # Next.js App Router Frontend
│       └── src/
│           ├── app/            # App Router pages (auth, projects/[projectId]/...)
│           ├── components/     # Shared UI primitives (shadcn/ui, AppShell, CommandPalette, Drawer)
│           ├── features/       # Feature-sliced modules (requirements, test-cases, test-runs, bugs, rtm)
│           │   └── <feature>/
│           │       ├── api/    # Typed API client calls
│           │       ├── components/
│           │       ├── hooks/  # TanStack Query hooks + Query Key Factory
│           │       └── types/
│           ├── lib/            # Fetch wrapper (auto refresh), SSE listener, sanitize, utils
│           └── stores/         # Zustand stores (auth memory token, UI drawer/theme/palette)
├── packages/
│   └── shared/                 # @spectrace/shared
│       └── src/
│           ├── enums/          # Canonical Enums (Roles, Statuses, Audit Actions)
│           ├── errors/         # ErrorCode constants & metadata
│           ├── schemas/        # Zod schemas cho Request/Response tung module
│           └── utils/          # Entity code formatter (SPC-REQ-001), CSV formula sanitizer
├── package.json
├── pnpm-workspace.yaml
└── turbo.json
```

---

## 3. Vòng đời Xử lý HTTP Request (Request Lifecycle)

Mỗi request đi vào `apps/api` đều phải đi qua một chuỗi pipeline nhất quán trước khi chạm vào dữ liệu PostgreSQL:

```mermaid
sequenceDiagram
    autonumber
    participant C as "Next.js Client"
    participant F as "Fastify Adapter & Pino"
    participant T as "ThrottlerGuard"
    participant A as "JwtAuthGuard"
    participant R as "ProjectRoleGuard"
    participant P as "ZodValidationPipe"
    participant CTRL as "Module Controller"
    participant SVC as "Module Service"
    participant REPO as "Drizzle Repository"
    participant DB as "PostgreSQL 16"

    C->>F: HTTP Request + Authorization: Bearer JWT
    F->>F: Gan X-Request-Id (UUID) & khoi tao Pino child logger
    F->>T: Kiem tra Rate Limit (IP / Endpoint)
    alt Vuot gioi han Rate Limit
        T-->>C: 429 COMMON_RATE_LIMITED
    end
    T->>A: Xac thuc chu ky & han dung JWT Access Token
    alt Token thieu hoac het han
        A-->>C: 401 AUTH_UNAUTHORIZED / AUTH_TOKEN_EXPIRED
    end
    A->>R: Kiem tra :projectId & vai tro trong project_members
    alt Khong phai thanh vien hoac sai Role
        R-->>C: 403 PROJECT_ACCESS_DENIED / PROJECT_FORBIDDEN_ROLE
    end
    R->>P: Validate Params, Query, Body bang @spectrace/shared Zod Schema
    alt Du lieu khong hop le
        P-->>C: 400 COMMON_VALIDATION_ERROR { details }
    end
    P->>CTRL: Chuyen DTO da parse sach se
    CTRL->>SVC: Goi nghiep vu (khoi tao db.transaction neu ghi >= 2 bang)
    SVC->>REPO: Thuc thi truy van co WHERE project_id = :projectId AND deleted_at IS NULL
    REPO->>DB: Parameterized SQL Query
    DB-->>REPO: Ket qua
    REPO-->>SVC: Domain rows
    SVC-->>CTRL: Ket qua nghiep vu (phat SSE sau khi commit)
    CTRL-->>C: ResponseTransformInterceptor -> { success: true, data, meta }
```

---

## 4. Kiến trúc SSE Thời gian thực & Chống Rò rỉ Bộ nhớ (Anti-Memory-Leak SSE)

### 4.1. Tại sao cần thiết kế SSE chặt chẽ trên Fastify?
Trong Node.js/Fastify, một kết nối SSE bị treo (client đóng tab, mất mạng di động, proxy ngắt idle timeout) nếu không được dọn dẹp đúng cách sẽ để lại:
1. `setInterval` heartbeat chạy vô tận gây **Memory Leak** và tăng CPU nền.
2. Tham chiếu `ServerResponse` / `Subject` không bao giờ bị Garbage Collector thu hồi.
3. Lỗi `ERR_STREAM_WRITE_AFTER_END` làm crash tiến trình nếu emitter cố ghi vào socket đã đóng.

### 4.2. Cơ chế Kiến trúc SSE của SpecTrace

```mermaid
flowchart TD
    COMMIT["Service: PostgreSQL Transaction COMMIT thanh cong"] --> EMIT["SseEventBus.emitToProject(projectId, event)"]
    EMIT --> MAP["Lookup Map<projectId, Set<SseClient>>"]
    MAP --> LOOP["Lap qua tung SseClient dang hoat dong"]
    LOOP --> CHECK{"stream.writableEnded || stream.destroyed?"}
    CHECK -->|"Co"| CLEANUP["Tu dong go client & clearInterval"]
    CHECK -->|"Khong"| WRITE["Ghi frame: id, event, data + \\n\\n"]

    CONN["Client ket noi GET /projects/:id/events"] --> CAP{"User co >= 5 ket noi SSE?"}
    CAP -->|"Co"| REJECT["Dong ket noi cu nhat hoac tra 429 SSE_CONNECTION_LIMIT"]
    CAP -->|"Khong"| REG["Dang ky SseClient + bat setInterval(25s) gui ': keep-alive'"]
    REG --> LISTEN["Lang nghe req.raw.on('close') & res.on('error')"]
    LISTEN -->|"Khi ngat ket noi"| CLEANUP
```

### 4.3. Các Ràng buộc Bắt buộc của SSE Module (`events`)
1. **Post-Commit Emission:** Tuyệt đối không gọi `sseBus.emit(...)` bên trong callback `db.transaction(async (tx) => { ... })`. Phải `await db.transaction(...)` hoàn tất trước, sau đó mới phát sự kiện SSE.
2. **Idempotent Cleanup Function:** Mỗi kết nối tạo ra đúng 1 hàm `cleanup()` chạy một lần duy nhất (dùng cờ `let cleaned = false`), chịu trách nhiệm:
   - `clearInterval(heartbeatTimer)`
   - Xóa client khỏi `projectSubscribers.get(projectId)` và xóa key `projectId` khỏi `Map` nếu `Set.size === 0` (tránh phình to Map theo thời gian).
   - Giảm bộ đếm kết nối của `userId`.
   - Gỡ listener nếu cần và gọi `reply.raw.end()` an toàn.
3. **Auth Header qua Fetch Stream:** Client dùng `@microsoft/fetch-event-source` để gửi `Authorization: Bearer <accessToken>` trong header (cấm truyền JWT qua URL query string `?token=...` để không lộ token vào Nginx access logs hoặc browser history). Khi nhận `401` trên stream, client tự kích hoạt `POST /auth/refresh` rồi mở lại stream.
4. **Giới hạn Kết nối (Connection Quota):** Tối đa `5` luồng SSE đồng thời trên mỗi `userId` (hỗ trợ mở nhiều tab hợp lý, đồng thời chống cạn kiệt file descriptor).
5. **Lộ trình Mở rộng Đa Node (Phase 2):** Interface `SseEventBus` trừu tượng hóa hàm `publish(projectId, event)`. Trong MVP dùng `InMemorySseEventBus`; khi scale ngang nhiều API instances chỉ cần thay adapter sang `RedisPubSubSseEventBus` mà không sửa bất kỳ nghiệp vụ nào ở Service.
