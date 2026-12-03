# Sổ tay Triển khai & Vận hành Production (Deployment Runbook) — SpecTrace

**Phiên bản tài liệu:** 1.0.0  
**Mục tiêu hạ tầng:** Containerized Docker (Kubernetes / ECS / Docker Swarm / Railway / Fly.io) + Managed PostgreSQL 16+  
**Tham chiếu:** [system-overview.md](file:///d:/Tools/SpecTrace/docs/02-architecture/system-overview.md), [safe-migration/SKILL.md](file:///d:/Tools/SpecTrace/.agents/skills/safe-migration/SKILL.md)

---

## 1. Chiến lược Build Docker Multi-Stage cho Monorepo

Do SpecTrace sử dụng `pnpm workspace` + `Turborepo`, việc copy toàn bộ repo vào container cuối sẽ làm phình kích thước image và mất cache Docker layer. Bắt buộc dùng **`turbo prune --docker`** theo mô hình 4 stage:

```mermaid
flowchart LR
    S1["Stage 1: Pruner (node:22-alpine + turbo prune --scope=@spectrace/api --docker)"] --> S2["Stage 2: Installer (Copy out/json & pnpm install --frozen-lockfile)"]
    S2 --> S3["Stage 3: Builder (Copy out/full & turbo build --filter=@spectrace/api...)"]
    S3 --> S4["Stage 4: Runner (node:22-alpine non-root user + dist only)"]
```

### Quy tắc Bảo mật & Tối ưu Image
1. **Base Image:** `node:22-alpine` cho cả `backend/` và `frontend/`.
2. **Non-root User:** Bắt buộc tạo và chạy dưới user `nodejs` (UID `1001`), tuyệt đối không chạy container bằng `root`.
3. **Next.js Standalone Output:** Bật `output: 'standalone'` trong `next.config.ts` để `Dockerfile.web` chỉ copy `.next/standalone`, `.next/static`, và `public` (~120–150MB).
4. **Migration Runner Image hoặc Job:** Đóng gói thư mục `backend/src/db/migrations` và script runner Drizzle (`migrate.ts`) thành một command riêng chạy trước khi rolling update API server.
5. **HTTP/2 & Proxy Buffering cho SSE:** Trên Reverse Proxy (Nginx / Envoy / ALB) đứng trước API, **bắt buộc tắt response buffering** riêng cho route `/api/v1/projects/*/events` (`X-Accel-Buffering: no`, `proxy_buffering off`, `proxy_read_timeout 3600s`) để sự kiện SSE đẩy xuống trình duyệt tức thì không bị kẹt trong buffer.
6. **An toàn Production Flags:** Trên `production`, bắt buộc tắt Swagger UI (`/api/docs` chỉ bật ở `development`/`staging` hoặc đặt sau lớp bảo vệ riêng) và đặt `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=false` để ẩn toàn bộ nút Quick Demo Login.
7. **CI Quality Gate (`.github/workflows/ci.yml`):** Mọi thay đổi trước khi merge vào `main` và build image deploy phải vượt qua pipeline GitHub Actions: `pnpm install --frozen-lockfile` → `pnpm lint` → `pnpm typecheck` → `pnpm test` → `pnpm build`.

---

## 2. Quy trình Migration Cơ sở dữ liệu An toàn (Zero-Downtime Safe Migration)

Tuyệt đối **không** chạy `drizzle-kit push` trên Staging/Production và **không** chạy migration tự động bên trong hàm `bootstrap()` của `main.ts` khi API đang scale nhiều replica (tránh deadlock migration song song).

### Quy trình 5 Bước Chuẩn trên Production

1. **Bước 1 — Pre-Migration Snapshot Backup:**
   - Chụp snapshot RDS/Cloud SQL hoặc chạy backup logic trước thời điểm deploy:
     ```bash
     pg_dump "$DATABASE_URL" --format=custom --no-owner --file="backup_pre_release_$(date -u +%Y%m%dT%H%M%SZ).dump"
     ```
2. **Bước 2 — Kiểm tra Tính tương thích (Expand-and-Contract Pattern):**
   - Mọi thay đổi schema phải tương thích ngược với phiên bản API đang chạy (N-1) trong lúc rolling update:
     - *Thêm cột mới:* Luôn thêm dạng `NULLABLE` hoặc có `DEFAULT` trước (Expand).
     - *Đổi tên hoặc xóa cột:* Không `DROP COLUMN` ngay trong cùng release đang bỏ dùng cột đó; triển khai code mới ngừng đọc/ghi cột cũ trước, sau đó mới xóa cột ở release kế tiếp (Contract).
3. **Bước 3 — Chạy Migration Job Độc lập:**
   - Chạy container job một lần với biến môi trường `PGOPTIONS="-c lock_timeout=5000 -c statement_timeout=30000"`:
     ```bash
     node dist/db/migrate.js
     ```
   - `lock_timeout=5s` bảo vệ hệ thống không bị treo toàn bộ truy vấn ứng dụng nếu một bảng lớn đang bận lock.
4. **Bước 4 — Rolling Update API & Web Containers:**
   - Cập nhật image mới cho `api` trước (chờ `/api/v1/health/ready` trả `200 OK`), sau đó mới cập nhật `web` (đảm bảo API mới đã sẵn sàng phục vụ contract mới).
5. **Bước 5 — Post-Deploy Smoke Check:**
   - Kiểm tra `/api/v1/health/live`, `/api/v1/health/ready`, đăng nhập thử, mở SSE stream và kiểm tra log Pino không phát sinh `500` hoặc lỗi schema mismatch.

---

## 3. Kế hoạch Rollback (Rollback Plan)

### Kịch bản A: Lỗi Ứng dụng (API/Web Bug sau khi deploy, DB Migration tương thích ngược)
1. Giữ nguyên schema DB mới (vì đã tuân thủ Expand-and-Contract nên code cũ N-1 vẫn chạy bình thường).
2. Rollback tag Docker image của `frontend/` và `backend/` về phiên bản ổn định liền trước (`v_prev`).
3. Xác minh `/api/v1/health/ready` xanh và tỷ lệ lỗi HTTP 5xx trở về `0%`.

### Kịch bản B: Lỗi Nghiêm trọng từ Migration hoặc Hỏng Dữ liệu
1. Đặt hệ thống vào chế độ bảo trì (ngừng traffic ghi vào API).
2. **Không** chạy script down-migration tự chế xóa bảng/cột nếu có rủi ro mất dữ liệu phát sinh. Ưu tiên viết **Forward-Fix Migration** nếu có thể sửa nhanh trong < 15 phút.
3. Nếu dữ liệu đã bị sai lệch trên diện rộng, thực hiện **Point-in-Time Recovery (PITR)** hoặc `pg_restore` từ bản backup ở Bước 1 lên DB mới, trỏ lại `DATABASE_URL` và rollback cả container `api` + `web` về bản `v_prev`.

---

## 4. Health Checks, Logging & Giám sát (Observability)

### 4.1. Health Check Endpoints
| Endpoint | Mục đích | Điều kiện `200 OK` | Điều kiện `503 Service Unavailable` |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | Docker Compose & General Health Check (`backend` ↔ `frontend`) | App đang chạy và `SELECT 1` PostgreSQL thành công (`200 OK`) | Mất kết nối PostgreSQL hoặc đang shutdown (`503 Service Unavailable`) |
| `GET /api/v1/health/live` | Liveness Probe (K8s/Docker) | Event loop Node.js phản hồi bình thường | Process treo hoặc đang shutdown |
| `GET /api/v1/health/ready` | Readiness Probe (Load Balancer) | Thực thi `SELECT 1` tới PostgreSQL thành công trong `< 1000ms` | Mất kết nối PostgreSQL hoặc đang trong quá trình `SIGINT`/`SIGTERM` Graceful Shutdown |

### 4.2. Graceful Shutdown
Khi nhận tín hiệu `SIGTERM` hoặc `SIGINT`, Fastify API bắt buộc:
1. Đánh dấu trạng thái readiness thành `false` để Load Balancer ngừng đẩy request mới.
2. Đóng toàn bộ kết nối SSE đang mở một cách sạch sẽ (gửi sự kiện đóng hoặc ngắt stream + `clearInterval`).
3. Chờ tối đa `10 giây` để các HTTP request đang xử lý (bao gồm DB transactions) hoàn tất.
4. Đóng connection pool PostgreSQL (`pool.end()`) trước khi `process.exit(0)`.

### 4.3. Structured Logging (`nestjs-pino`) & Redaction
- Mọi log xuất ra `stdout` dạng JSON để Docker/FluentBit/CloudWatch thu thập.
- Mỗi dòng log luôn mang `requestId`, `method`, `url`, `statusCode`, `responseTimeMs`, và `userId` (nếu đã xác thực).
- **Redaction Bắt buộc:** Cấu hình `pino.redact` ẩn hoàn toàn (`[REDACTED]`) các path:
  - `req.headers.authorization`
  - `req.headers.cookie`
  - `res.headers["set-cookie"]`
  - `*.password`, `*.passwordHash`, `*.accessToken`, `*.refreshToken`, `*.tokenHash`

### 4.4. Chỉ số Cảnh báo Vận hành Đề xuất (Baseline Alerts)
| Chỉ số | Ngưỡng cảnh báo (Warning) | Ngưỡng khẩn cấp (Critical) |
| :--- | :--- | :--- |
| Tỷ lệ lỗi HTTP `5xx` | `> 1%` trong 5 phút | `> 5%` trong 2 phút |
| API Latency P95 | `> 300ms` | `> 800ms` |
| PostgreSQL Pool Waiting Clients | `> 5` kết nối chờ | `> 20` kết nối chờ trong 1 phút |
| Active SSE Connections / Node | `> 2.000` kết nối | `> 4.500` kết nối hoặc RSS Memory > 80% |
| Failed Login / Token Reuse Spikes | `> 30` sự kiện `AUTH_TOKEN_REUSED` / 5 phút | Phát hiện brute-force hoặc rò rỉ phiên trên diện rộng |
