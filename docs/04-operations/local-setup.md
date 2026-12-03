# Hướng dẫn Cài đặt Môi trường Phát triển Local (Local Setup) — SpecTrace

**Phiên bản tài liệu:** 1.0.0  
**Hệ điều hành hỗ trợ:** Windows 11 (PowerShell / WSL2), macOS (Apple Silicon / Intel), Linux (Ubuntu 22.04+)  
**Tham chiếu:** [implementation-plan.md](file:///d:/Tools/SpecTrace/docs/04-operations/implementation-plan.md), [AGENTS.md](file:///d:/Tools/SpecTrace/AGENTS.md)

---

## 1. Yêu cầu Phần mềm Tiên quyết (Prerequisites)

Đảm bảo máy phát triển đã cài đặt đúng các phiên bản tối thiểu sau:

| Công cụ | Phiên bản yêu cầu | Kiểm tra nhanh | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Node.js** | `>= 22.11.0` (LTS) | `node -v` | Khuyến nghị quản lý qua `fnm`, `nvm` hoặc `mise` |
| **pnpm** | `>= 9.12.0` | `pnpm -v` | Bắt buộc dùng `pnpm` (không dùng `npm` hay `yarn`); bật qua `corepack enable` |
| **Docker & Compose** | Docker `>= 24.0`, Compose v2 | `docker compose version` | Chạy PostgreSQL 16 cục bộ |
| **Git** | `>= 2.40` | `git --version` | Hỗ trợ Husky git hooks |

---

## 2. Cấu hình Hạ tầng Docker Cục bộ (`docker/docker-compose.yml`)

SpecTrace sử dụng PostgreSQL 16 với múi giờ mặc định **UTC** (`TZ=UTC`, `PGTZ=UTC`) và một database riêng biệt cho Integration Tests nếu cần tách ly. Trong cấu hình full-stack container, service `backend` khai báo `healthcheck` gọi `GET /api/health` để đảm bảo service `frontend` (`depends_on: backend: condition: service_healthy`) chỉ khởi chạy khi `backend` và PostgreSQL đã sẵn sàng:

- **Service `postgres`:**
  - Image: `postgres:16-alpine`
  - Port ánh xạ: `5432:5432`
  - Environment: `POSTGRES_USER=spectrace`, `POSTGRES_PASSWORD=spectrace_dev_password`, `POSTGRES_DB=spectrace_dev`, `TZ=UTC`
  - Volume: `spectrace_pg_data:/var/lib/postgresql/data`
  - Healthcheck: `pg_isready -U spectrace -d spectrace_dev` (interval `5s`, retries `10`)
- **Service `postgres-test` (Tùy chọn cho test song song):**
  - Port ánh xạ: `5433:5432`
  - Database: `spectrace_test` (dùng `tmpfs` `/var/lib/postgresql/data` để chạy Integration Test cực nhanh)

---

## 3. Cấu hình Biến Môi trường (`.env.example` Reference)

### 3.1. Backend (`backend/.env`)

| Biến môi trường | Bắt buộc | Ví dụ giá trị (Local) | Mô tả |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | Có | `development` | `development` \| `test` \| `production` |
| `PORT` | Có | `4000` | Cổng lắng nghe của Fastify API |
| `API_PREFIX` | Có | `api/v1` | Tiền tố URL toàn cục |
| `DATABASE_URL` | Có | `postgresql://spectrace:spectrace_dev_password@localhost:5432/spectrace_dev` | Chuỗi kết nối PostgreSQL chính |
| `TEST_DATABASE_URL` | Test | `postgresql://spectrace:spectrace_dev_password@localhost:5433/spectrace_test` | Chuỗi kết nối PostgreSQL cho Vitest/Supertest |
| `JWT_ACCESS_SECRET` | Có | *(Tối thiểu 32 bytes ngẫu nhiên)* | Khóa ký Access Token (JWT) |
| `JWT_ACCESS_TTL` | Có | `15m` | Thời hạn sống Access Token |
| `REFRESH_TOKEN_TTL_DAYS` | Có | `7` | Thời hạn sống Refresh Token Cookie |
| `COOKIE_SECRET` | Có | *(Tối thiểu 32 bytes ngẫu nhiên)* | Khóa ký Fastify Cookie |
| `COOKIE_SECURE` | Có | `false` | `false` trên `localhost` HTTP, bắt buộc `true` trên HTTPS Production |
| `CORS_ORIGINS` | Có | `http://localhost:3000` | Danh sách origin được phép (phân tách bằng dấu phẩy) |
| `THROTTLE_TTL_MS` | Có | `60000` | Cửa sổ thời gian Rate Limit (ms) |
| `THROTTLE_LIMIT` | Có | `100` | Số request tối đa mỗi cửa sổ (API chung) |
| `LOG_LEVEL` | Có | `debug` | `fatal` \| `error` \| `warn` \| `info` \| `debug` |

**Lệnh sinh chuỗi bí mật an toàn (chạy trên PowerShell hoặc Node.js):**
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3.2. Frontend (`frontend/.env.local`)

| Biến môi trường | Bắt buộc | Ví dụ giá trị (Local) | Mô tả |
| :--- | :---: | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Có | `http://localhost:4000/api/v1` | URL gốc gọi API & SSE từ trình duyệt |
| `INTERNAL_API_URL` | Có | `http://localhost:4000/api/v1` | URL nội bộ khi Server Components gọi API (trong Docker dùng tên service `http://api:4000/api/v1`) |
| `NEXT_PUBLIC_APP_NAME` | Không | `SpecTrace` | Tên hiển thị trên UI & tiêu đề trang |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` | Không | `true` | Bật/tắt cụm nút **"Quick Login as Demo Admin / BA / QA / Dev"** trên trang `/login` (`true` ở local/demo, bắt buộc `false` ở production) |

---

## 4. Quy trình Cài đặt Từng bước

1. **Cài đặt dependencies toàn Monorepo:**
   ```bash
   pnpm install
   ```
2. **Sao chép file biến môi trường và điền giá trị secret:**
   - Tạo `backend/.env` từ `backend/.env.example`.
   - Tạo `frontend/.env.local` từ `frontend/.env.example`.
3. **Khởi động PostgreSQL container:**
   ```bash
   docker compose up -d postgres postgres-test
   ```
4. **Build package `@spectrace/shared` trước lần chạy đầu:**
   ```bash
   pnpm --filter @spectrace/shared build
   ```
5. **Chạy Migration và Seed dữ liệu mẫu:**
   ```bash
   pnpm --filter @spectrace/api db:migrate
   pnpm --filter @spectrace/api db:seed
   ```
6. **Khởi động đồng thời API và Web ở chế độ Development (Turborepo):**
   ```bash
   pnpm dev
   ```
   - Frontend Web: `http://localhost:3000`
   - Backend API: `http://localhost:4000/api/v1`
   - Swagger UI (chỉ bật ở `development`/`staging`): `http://localhost:4000/api/docs`
   - Health Check (`200 OK` / `503`): `curl http://localhost:4000/api/health` (hoặc `http://localhost:4000/api/v1/health/ready`)

---

## 5. Tài khoản Seed Mẫu (Kiểm thử Đủ 5 Vai trò RBAC)

Sau khi chạy `db:seed` (`backend/src/database/seeds/seed.ts`), hệ thống tạo sẵn Project **`SPC` (SpecTrace Demo Workspace)** kèm dữ liệu thực tế (**10 Requirement**, **20 Test Case** trong đó có sẵn một số ở trạng thái `NEEDS_REVIEW`, **2 Test Run**, và **5 Bug** trải đều các cột Kanban) cùng 5 tài khoản đại diện (mật khẩu chung cho môi trường dev: `SpecTrace@123`). Khi `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true`, màn hình `/login` cung cấp nút **Quick Login** cho 4 vai trò chính (`Admin / BA / QA / Dev`):

| Email | Vai trò trong Project `SPC` | Mục đích kiểm thử nhanh |
| :--- | :--- | :--- |
| `admin@spectrace.dev` | `ADMIN` | Cấu hình dự án, mời/đổi vai trò thành viên, xóa mềm |
| `ba@spectrace.dev` | `BA` | Tạo/sửa Requirement (kích hoạt Version Bump + Impact Analysis) |
| `qa@spectrace.dev` | `QA` | Tạo Test Case, chạy Test Run, tạo Bug 1-Click, Verify/Close Bug |
| `dev@spectrace.dev` | `DEV` | Nhận Bug (`IN_PROGRESS`), sửa và chuyển `FIXED` |
| `viewer@spectrace.dev` | `VIEWER` | Xem Dashboard, RTM, Export CSV, kiểm tra bị chặn mọi thao tác ghi (`403`) |

---

## 6. Danh sách Lệnh CLI Chuẩn trong Monorepo

| Lệnh | Phạm vi | Tác dụng |
| :--- | :--- | :--- |
| `pnpm dev` | Toàn bộ | Chạy song song `shared` (watch), `api` (watch), `web` (dev) |
| `pnpm build` | Toàn bộ | Build theo thứ tự Turborepo (`shared` → `api` & `web`) |
| `pnpm typecheck` | Toàn bộ | Kiểm tra `tsc --noEmit` trên tất cả workspaces |
| `pnpm lint` | Toàn bộ | Kiểm tra Biome lint & format rules |
| `pnpm test` | Toàn bộ | Chạy Unit & Integration Tests (Vitest) |
| `pnpm --filter @spectrace/api test:e2e` | API | Chạy Supertest Integration Suite với `TEST_DATABASE_URL` |
| `pnpm --filter @spectrace/web test:e2e` | Web | Chạy Playwright E2E Tests |
| `pnpm --filter @spectrace/api db:generate` | DB | Sinh file SQL migration mới từ Drizzle schema |
| `pnpm --filter @spectrace/api db:migrate` | DB | Áp dụng các migration đang chờ vào PostgreSQL |
| `pnpm --filter @spectrace/api db:seed` | DB | Nạp dữ liệu mẫu idempotent cho môi trường dev |

---

## 7. Xử lý Sự cố Thường gặp (Troubleshooting)

1. **Lỗi `Cannot find module '@spectrace/shared'` khi mới clone repo:**
   - *Nguyên nhân:* `packages/shared` chưa được build ra `dist/` trước khi `api` hoặc `web` import.
   - *Khắc phục:* Chạy `pnpm --filter @spectrace/shared build`.
2. **Lỗi Cookie `spectrace_refresh` không được trình duyệt lưu trên `http://localhost:3000`:**
   - *Nguyên nhân:* Đặt `COOKIE_SECURE=true` trên môi trường HTTP không có TLS, hoặc Frontend gọi API qua `127.0.0.1` trong khi Web chạy ở `localhost` (lệch site/origin).
   - *Khắc phục:* Giữ `COOKIE_SECURE=false` ở local dev và dùng đồng nhất `localhost` cho cả `localhost:3000` và `localhost:4000`.
3. **Lỗi múi giờ lệch khi chạy test trên Windows:**
   - *Nguyên nhân:* PostgreSQL local không đặt `TZ=UTC` hoặc viết câu test so sánh local string.
   - *Khắc phục:* Đảm bảo container Docker đặt `TZ=UTC` và toàn bộ schema dùng `TIMESTAMPTZ` (so sánh dạng ISO-8601 UTC).
