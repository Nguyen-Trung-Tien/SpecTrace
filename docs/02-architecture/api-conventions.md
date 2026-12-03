# Chuẩn Thiết kế RESTful API & Hợp đồng Dữ liệu (API Conventions) — SpecTrace

**Phiên bản tài liệu:** 1.0.0  
**Base Prefix:** `/api/v1`  
**Content-Type:** `application/json; charset=utf-8` (trừ SSE `text/event-stream` và CSV Export `text/csv`)  
**Tham chiếu:** [rbac-matrix.md](file:///d:/Tools/SpecTrace/docs/01-prd/rbac-matrix.md), [database-erd.md](file:///d:/Tools/SpecTrace/docs/02-architecture/database-erd.md)

---

## 1. Nguyên tắc Thiết kế RESTful & Versioning

1. **URL Prefix & Tài nguyên:**
   - Toàn bộ API gắn tiền tố `/api/v1/` (ngoại trừ `/api/health` cho Docker/LB healthcheck và `/api/docs` cho Swagger UI).
   - Mọi tài nguyên thuộc dự án bắt buộc phân cấp dưới `/api/v1/projects/:projectId/...` (ví dụ `/api/v1/projects/:projectId/requirements`).
   - Sử dụng danh từ số nhiều `kebab-case` (`test-cases`, `test-runs`, `test-results`, `audit-logs`).
   - Chỉ sử dụng động từ cho các tác vụ chuyển trạng thái hoặc thao tác nghiệp vụ phức tạp (RPC-style sub-resources): `POST .../acknowledge-review`, `POST .../create-bug`, `PATCH .../transition`, `POST .../complete`.
2. **Request Tracing (`x-request-id`) & CORS Hardening:**
   - `nestjs-pino` tự động sinh (hoặc kế thừa) `x-request-id` (UUID) cho mọi HTTP request, gắn vào toàn bộ log dòng của request đó, đồng thời trả lại trong HTTP response header `x-request-id` và `meta.requestId`.
   - Cấu hình CORS chặt chẽ: `credentials: true`, danh sách origin đọc từ biến môi trường `CORS_ORIGINS`, **cấm tuyệt đối** wildcard `*` để bảo vệ `HttpOnly` Refresh Token Cookie.
2. **Ngữ nghĩa HTTP Methods & Status Codes:**
   - `GET`: Đọc dữ liệu (idempotent, không gây side effect) → `200 OK`.
   - `POST`: Tạo mới tài nguyên (`201 Created`) hoặc thực thi action (`200 OK` / `201 Created`).
   - `PATCH`: Cập nhật từng phần hoặc chuyển trạng thái (`200 OK`).
   - `DELETE`: Xóa mềm hoặc hủy liên kết (`200 OK` kèm payload xác nhận hoặc `204 No Content`).
   - Mã lỗi chuẩn: `400` (Validation), `401` (Unauthenticated / Expired), `403` (Forbidden / Non-member), `404` (Not Found / Cross-project scoped), `409` (Conflict / Optimistic Lock / Duplicate), `422` (Business State Violation), `429` (Rate Limit), `500` (Internal Error).
3. **Optimistic Concurrency Control (`409 RESOURCE_CONFLICT`):**
   - Khi cập nhật `requirements`, `test_cases`, hoặc `bugs`, client bắt buộc gửi kèm `version` (hoặc `updatedAt` / `expectedVersion`) trong body.
   - Backend kiểm tra khớp điều kiện này ngay trong mệnh đề `WHERE` của lệnh `UPDATE` (`WHERE id = :id AND project_id = :projectId AND version = :version AND deleted_at IS NULL`). Nếu không có bản ghi nào khớp (`0` rows affected), trả về HTTP `409 Conflict` với mã lỗi chuẩn `RESOURCE_CONFLICT` (hoặc `REQ_VERSION_CONFLICT` chuyên biệt cho luồng bump version Requirement).

---

## 2. Định dạng JSON Response Thống nhất (Response Envelope)

### 2.1. Phản hồi Thành công — Đơn thực thể (Single Resource)
```json
{
  "success": true,
  "data": {
    "id": "b8c4c1a0-2d13-4b88-8b2f-99a1c3f1e201",
    "code": "SPC-REQ-001",
    "title": "Xac thuc nguoi dung bang JWT va Refresh Token",
    "version": 2,
    "status": "APPROVED"
  },
  "meta": {
    "requestId": "7f3e9b10-91e2-4c3b-991a-1234567890ab",
    "timestamp": "2026-12-03T11:30:00.000Z"
  }
}
```

### 2.2. Phản hồi Thành công — Danh sách Có Phân trang (Paginated List)
```json
{
  "success": true,
  "data": [
    {
      "id": "a1b2c3d4-0000-4000-8000-000000000001",
      "code": "SPC-TC-001",
      "status": "NEEDS_REVIEW"
    }
  ],
  "meta": {
    "requestId": "8a1c4d20-12ab-45cd-89ef-0987654321fe",
    "timestamp": "2026-12-03T11:31:00.000Z",
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 45,
      "totalPages": 3,
      "hasNextPage": true,
      "hasPrevPage": false
    }
  }
}
```

### 2.3. Phản hồi Lỗi (Error Envelope)
> **Quy tắc Ranh giới Đa ngôn ngữ (i18n Error Boundary):** Backend **không** dịch `error.message` sang tiếng Việt hay theo header `Accept-Language`. `error.message` luôn giữ bằng tiếng Anh để phục vụ log/debugging, còn Frontend dùng `error.code` để ánh xạ sang key `errors.<CODE>` trong `frontend/messages/{locale}.json`.

```json
{
  "success": false,
  "error": {
    "code": "REQ_VERSION_CONFLICT",
    "message": "Requirement has been modified by another user. Please reload before saving.",
    "details": {
      "expectedVersion": 1,
      "currentVersion": 2
    }
  },
  "meta": {
    "requestId": "9c2f1a88-55bc-4f11-90aa-112233445566",
    "timestamp": "2026-12-03T11:32:00.000Z"
  }
}
```

---

## 3. Quy ước Phân trang, Sắp xếp & Lọc (Pagination, Sorting & Filtering)

| Query Parameter | Kiểu | Mặc định | Giới hạn / Giá trị hợp lệ | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `page` | `integer` | `1` | `>= 1` | Trang hiện tại (1-indexed) |
| `limit` | `integer` | `20` | `1 .. 100` | Số phần tử mỗi trang |
| `q` | `string` | `undefined` | Max 100 ký tự | Tìm kiếm không phân biệt hoa thường theo `code` hoặc `title` (`ILIKE`) |
| `sortBy` | `string` | `updatedAt` | Whitelist theo từng module (VD: `createdAt`, `updatedAt`, `code`, `priority`, `status`) | Trường sắp xếp |
| `sortOrder` | `enum` | `desc` | `asc` \| `desc` | Chiều sắp xếp |
| `status` | `string` | `undefined` | Enum hợp lệ (hỗ trợ comma-separated: `OPEN,REOPENED`) | Lọc theo trạng thái |
| `priority` | `string` | `undefined` | `CRITICAL,HIGH,MEDIUM,LOW` | Lọc theo độ ưu tiên |

---

## 4. Danh sách Endpoint Dự kiến theo Module (`/api/v1`)

### 4.1. Auth Module (`/api/v1/auth`)
| Method | Endpoint | Auth / Role | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public (Rate limit) | Đăng ký tài khoản mới |
| `POST` | `/auth/login` | Public (Rate limit) | Đăng nhập, trả `accessToken` + set `HttpOnly` cookie `spectrace_refresh` |
| `POST` | `/auth/refresh` | Cookie (Rate limit) | Xoay vòng Refresh Token & cấp `accessToken` mới |
| `POST` | `/auth/logout` | `JwtAuthGuard` | Thu hồi Refresh Token hiện tại và xóa cookie |
| `GET` | `/auth/me` | `JwtAuthGuard` | Lấy hồ sơ user đang đăng nhập |

### 4.2. Projects & Members Module (`/api/v1/projects`)
| Method | Endpoint | Role tối thiểu | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/projects` | Authenticated User | Liệt kê các Project mà user là thành viên (kèm `myRole`) |
| `POST` | `/projects` | Authenticated User | Tạo Project mới & tự động gán creator làm `ADMIN` |
| `GET` | `/projects/:projectId` | `VIEWER` | Lấy chi tiết Project + thống kê nhanh |
| `PATCH` | `/projects/:projectId` | `ADMIN` | Cập nhật `name`, `description` |
| `DELETE` | `/projects/:projectId` | `ADMIN` | Xóa mềm Project |
| `GET` | `/projects/:projectId/members` | `VIEWER` | Danh sách thành viên & vai trò trong Project |
| `POST` | `/projects/:projectId/members` | `ADMIN` | Mời/thêm user theo `email` với `role` chỉ định |
| `PATCH` | `/projects/:projectId/members/:memberId` | `ADMIN` | Đổi vai trò thành viên (chặn mất Admin cuối) |
| `DELETE` | `/projects/:projectId/members/:memberId` | `ADMIN` | Gỡ thành viên khỏi Project (chặn gỡ Admin cuối) |

### 4.3. Requirements & Versioning Module (`/api/v1/projects/:projectId/requirements`)
| Method | Endpoint | Role được phép | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/projects/:projectId/requirements` | `VIEWER+` | Danh sách Requirement (lọc `status`, `priority`, `q`, `uncoveredOnly`) |
| `POST` | `/projects/:projectId/requirements` | `ADMIN`, `BA` | Tạo Requirement (`SPC-REQ-XXX`) + snapshot v1 |
| `GET` | `/projects/:projectId/requirements/:reqId` | `VIEWER+` | Chi tiết Requirement kèm danh sách Test Case liên kết |
| `PATCH` | `/projects/:projectId/requirements/:reqId` | `ADMIN`, `BA` | Cập nhật nội dung (Optimistic Lock + Bump version + Impact Flag + SSE) hoặc metadata |
| `DELETE` | `/projects/:projectId/requirements/:reqId` | `ADMIN`, `BA` | Xóa mềm Requirement |
| `GET` | `/projects/:projectId/requirements/:reqId/versions` | `VIEWER+` | Lịch sử tất cả snapshot phiên bản của Requirement |
| `GET` | `/projects/:projectId/requirements/:reqId/versions/compare` | `VIEWER+` | So sánh 2 phiên bản (`?from=1&to=2`) |

### 4.4. Test Cases & Links Module (`/api/v1/projects/:projectId/test-cases`)
| Method | Endpoint | Role được phép | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/projects/:projectId/test-cases` | `VIEWER+` | Danh sách Test Case (lọc `status=NEEDS_REVIEW`, `priority`, `q`) |
| `POST` | `/projects/:projectId/test-cases` | `ADMIN`, `QA` | Tạo Test Case (`SPC-TC-XXX`) kèm mảng `steps` JSONB |
| `GET` | `/projects/:projectId/test-cases/:tcId` | `VIEWER+` | Chi tiết Test Case kèm các Requirement liên kết & lịch sử lệch phiên bản |
| `PATCH` | `/projects/:projectId/test-cases/:tcId` | `ADMIN`, `QA` | Cập nhật tiêu đề, tiền điều kiện, trạng thái, và thứ tự `steps` |
| `DELETE` | `/projects/:projectId/test-cases/:tcId` | `ADMIN`, `QA` | Xóa mềm Test Case |
| `POST` | `/projects/:projectId/test-cases/:tcId/links` | `ADMIN`, `BA`, `QA` | Liên kết Test Case với một `requirementId` |
| `DELETE` | `/projects/:projectId/test-cases/:tcId/links/:reqId` | `ADMIN`, `BA`, `QA` | Hủy liên kết Test Case khỏi Requirement |
| `POST` | `/projects/:projectId/test-cases/:tcId/acknowledge-review` | `ADMIN`, `QA` | Xác nhận rà soát (`NEEDS_REVIEW` → `READY`) & cập nhật `linked_req_version` |

### 4.5. Test Runs & Results Module (`/api/v1/projects/:projectId/test-runs`)
| Method | Endpoint | Role được phép | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/projects/:projectId/test-runs` | `VIEWER+` | Danh sách Test Run kèm bộ đếm Pass/Fail/Untested |
| `POST` | `/projects/:projectId/test-runs` | `ADMIN`, `QA` | Tạo Test Run (`SPC-TR-XXX`) & đóng băng `test_case_snapshot` |
| `GET` | `/projects/:projectId/test-runs/:runId` | `VIEWER+` | Chi tiết Test Run & danh sách các `test_results` bên trong |
| `PATCH` | `/projects/:projectId/test-runs/:runId` | `ADMIN`, `QA` | Cập nhật tên/mô tả/môi trường khi chưa đóng |
| `POST` | `/projects/:projectId/test-runs/:runId/complete` | `ADMIN`, `QA` | Đóng Test Run (`COMPLETED` hoặc `ABORTED`) |
| `DELETE` | `/projects/:projectId/test-runs/:runId` | `ADMIN` | Xóa mềm Test Run |
| `PATCH` | `/projects/:projectId/test-results/:resultId` | `ADMIN`, `QA` | Chấm kết quả từng bước (`stepResults`) và trạng thái tổng (`PASS`/`FAIL`/`BLOCKED`/`SKIPPED`) |

### 4.6. Bugs Module (`/api/v1/projects/:projectId/bugs`)
| Method | Endpoint | Role được phép | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/projects/:projectId/bugs` | `VIEWER+` | Danh sách Bug (hỗ trợ Table & Kanban theo `status`, `severity`, `assigneeId`) |
| `POST` | `/projects/:projectId/bugs` | `ADMIN`, `BA`, `QA`, `DEV` | Tạo Bug thủ công (`SPC-BUG-XXX`) |
| `POST` | `/projects/:projectId/test-results/:resultId/create-bug` | `ADMIN`, `QA` | Tạo Bug 1-Click từ `Test Result = FAIL` (kế thừa snapshot steps & liên kết ngược) |
| `GET` | `/projects/:projectId/bugs/:bugId` | `VIEWER+` | Chi tiết Bug kèm liên kết Requirement / Test Case / Test Result |
| `PATCH` | `/projects/:projectId/bugs/:bugId` | `ADMIN`, `QA`, `DEV` | Cập nhật mô tả, severity, assignee |
| `PATCH` | `/projects/:projectId/bugs/:bugId/transition` | Theo Bug Matrix | Chuyển trạng thái Bug theo State Machine + RBAC |
| `DELETE` | `/projects/:projectId/bugs/:bugId` | `ADMIN` | Xóa mềm Bug |

### 4.7. Traceability, Dashboard, Audit & SSE
| Method | Endpoint | Role được phép | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/projects/:projectId/traceability` | `VIEWER+` | Dữ liệu Ma trận truy vết (hỗ trợ `filter=uncovered\|stale\|failing`) |
| `GET` | `/projects/:projectId/traceability/export` | `VIEWER+` | Tải file CSV RTM đã sanitize công thức |
| `GET` | `/projects/:projectId/dashboard/metrics` | `VIEWER+` | KPI & dữ liệu biểu đồ chất lượng dự án |
| `GET` | `/projects/:projectId/audit-logs` | `VIEWER+` | Nhật ký kiểm toán phân trang (lọc theo `entityType`, `entityId`, `action`, `actorId`) |
| `GET` | `/projects/:projectId/events` | `VIEWER+` | Luồng SSE thời gian thực (`text/event-stream`, payload kèm `metadata` để Frontend dịch theo locale) |
| `GET` | `/api/notifications` | Authenticated | Danh sách thông báo của user hiện tại (kèm `type`, `metadata`, `title` fallback, `unreadCount`, phân trang) |
| `PATCH` | `/api/notifications/:id/read` | Authenticated | Đánh dấu 1 thông báo là đã đọc (`is_read = true`, scoped theo `user_id`) |
| `PATCH` | `/api/notifications/read-all` | Authenticated | Đánh dấu tất cả thông báo chưa đọc của user hiện tại là đã đọc |
| `GET` | `/api/health` | Public | Health check tổng hợp (trạng thái app + `SELECT 1` PostgreSQL; `200 OK` / `503 Service Unavailable`; dùng cho Docker `healthcheck`) |
| `GET` | `/health/live` | Public | Liveness probe (tiến trình API đang chạy) |
| `GET` | `/health/ready` | Public | Readiness probe (kiểm tra `SELECT 1` PostgreSQL) |

---

## 5. Bảng Mã Lỗi Chuẩn (Standardized Error Codes)

Tất cả mã lỗi được định nghĩa tập trung trong `@spectrace/shared` (`ErrorCode` enum/const) để Backend throw và Frontend map thông báo UI chính xác:

| Mã lỗi (`error.code`) | HTTP Status | Ngữ cảnh phát sinh | Hành xử khuyến nghị trên Frontend |
| :--- | :---: | :--- | :--- |
| `COMMON_VALIDATION_ERROR` | `400` | Dữ liệu input sai Zod schema | Gắn lỗi chi tiết vào từng field của React Hook Form |
| `COMMON_RATE_LIMITED` | `429` | Vượt ngưỡng `@nestjs/throttler` | Hiện Toast cảnh báo thử lại sau `Retry-After` |
| `COMMON_INTERNAL_ERROR` | `500` | Lỗi hệ thống không mong muốn | Hiện thông báo chung kèm `requestId` để báo hỗ trợ |
| `AUTH_INVALID_CREDENTIALS` | `401` | Sai email hoặc mật khẩu khi login | Hiện lỗi dưới form đăng nhập |
| `AUTH_EMAIL_ALREADY_EXISTS` | `409` | Email đã đăng ký | Highlight trường email trên form đăng ký |
| `AUTH_UNAUTHORIZED` | `401` | Thiếu hoặc sai định dạng Access Token | Thử refresh token; nếu thất bại chuyển `/login` |
| `AUTH_TOKEN_EXPIRED` | `401` | Access Token hết hạn (15m) | Tự động gọi `/auth/refresh` ngầm và retry request |
| `AUTH_TOKEN_REUSED` | `401` | Phát hiện Refresh Token cũ bị dùng lại | Xóa session ngay lập tức, chuyển `/login` kèm cảnh báo bảo mật |
| `AUTH_ACCOUNT_DISABLED` | `403` | Tài khoản `is_active = false` | Khóa truy cập và hiển thị thông báo liên hệ Admin |
| `PROJECT_NOT_FOUND` | `404` | Không tìm thấy Project hoặc đã soft-delete | Điều hướng về trang danh sách Project |
| `PROJECT_KEY_ALREADY_EXISTS` | `409` | Trùng `key` dự án (VD: `SPC`) | Báo lỗi tại trường Project Key |
| `PROJECT_ACCESS_DENIED` | `403` | User không phải thành viên của `:projectId` | Hiển thị trang 403 Access Denied |
| `PROJECT_FORBIDDEN_ROLE` | `403` | Vai trò hiện tại không có quyền thực hiện thao tác | Hiện Toast báo thiếu quyền và disable control tương ứng |
| `PROJECT_LAST_ADMIN` | `409` | Hạ quyền hoặc xóa thành viên `ADMIN` cuối cùng | Hiện Toast giải thích Project cần tối thiểu 1 Admin |
| `PROJECT_MEMBER_ALREADY_EXISTS` | `409` | User đã là thành viên của Project | Hiện cảnh báo trên modal mời thành viên |
| `PROJECT_USER_NOT_FOUND` | `404` | Email được mời chưa có tài khoản SpecTrace | Thông báo yêu cầu người dùng đăng ký tài khoản trước |
| `REQ_NOT_FOUND` | `404` | Không tìm thấy Requirement trong Project | Đóng Drawer / hiển thị Empty State "Requirement not found" |
| `RESOURCE_CONFLICT` | `409` | Xung đột Optimistic Locking khi cập nhật `requirements`, `test_cases`, `bugs` (`version`/`updatedAt` không khớp) | Hiện banner cảnh báo xung đột dữ liệu kèm nút Reload bản mới nhất |
| `REQ_VERSION_CONFLICT` | `409` | `expectedVersion` không khớp `requirements.version` | Hiện modal/banner xung đột phiên bản kèm nút Reload bản mới nhất |
| `REQ_VERSION_NOT_FOUND` | `404` | Version number yêu cầu so sánh không tồn tại | Thông báo phiên bản không hợp lệ |
| `TC_NOT_FOUND` | `404` | Không tìm thấy Test Case trong Project | Hiển thị thông báo không tìm thấy |
| `TC_ALREADY_LINKED` | `409` | Cặp `(requirementId, testCaseId)` đã liên kết trước đó | Bỏ qua hoặc báo đã tồn tại liên kết |
| `TC_NOT_NEEDS_REVIEW` | `422` | Gọi `acknowledge-review` trên Test Case không ở `NEEDS_REVIEW` | Vô hiệu hóa nút Acknowledge hoặc refresh lại query |
| `TR_NOT_FOUND` | `404` | Không tìm thấy Test Run trong Project | Điều hướng về danh sách Test Runs |
| `TR_NO_VALID_TEST_CASES` | `422` | Danh sách `testCaseIds` rỗng hoặc chứa TC `DEPRECATED`/ngoài Project | Hiển thị lỗi chọn ít nhất 1 Test Case hợp lệ |
| `TR_ALREADY_CLOSED` | `409` | Sửa kết quả trên Test Run đã `COMPLETED`/`ABORTED` | Khóa form execution sang chế độ Read-only |
| `TR_RESULT_NOT_FOUND` | `404` | Không tìm thấy `test_result` trong Project | Hiển thị lỗi không tìm thấy |
| `BUG_NOT_FOUND` | `404` | Không tìm thấy Bug trong Project | Đóng Drawer / hiển thị lỗi |
| `BUG_SOURCE_NOT_FAILED` | `422` | Tạo Bug 1-Click từ Test Result có trạng thái khác `FAIL` | Ẩn nút "Create Bug" khi trạng thái không phải `FAIL` |
| `BUG_INVALID_TRANSITION` | `422` | Chuyển trạng thái Bug không hợp lệ theo State Machine | Rollback Kanban card & hiện Toast lý do |
| `SSE_CONNECTION_LIMIT` | `429` | Mở vượt quá 5 kết nối SSE đồng thời / user | Ngừng reconnect loop trên tab dư thừa |

---

## 6. Tài liệu API Tự động (OpenAPI / Swagger) & Health Check

### 6.1. OpenAPI / Swagger (`/api/docs`)
- **Công nghệ:** Tích hợp `@nestjs/swagger` kết hợp `patchNestJsSwagger()` từ `nestjs-zod` trong `backend/src/main.ts` để tự động sinh đặc tả OpenAPI 3.0 trực tiếp từ các Zod schema và DTO trong `packages/shared`.
- **Quy định bắt buộc đối với mọi Endpoint/DTO mới:**
  1. Controller phải gắn `@ApiTags('<Module>')` và `@ApiBearerAuth()` (trừ các route `@Public()`).
  2. Mỗi route handler phải khai báo `@ApiOperation({ summary: '...' })` và các `@ApiResponse({ status: ..., description: '...' })` tương ứng.
  3. Mọi DTO tạo từ `createZodDto(...)` dùng cho request/response phải tuân thủ chuẩn Zod schema trong `@spectrace/shared` để Swagger tự động render schema chính xác.
- **Kiểm soát môi trường:** Chỉ bật Swagger UI tại `/api/docs` khi `NODE_ENV` là `development` hoặc `staging` (hoặc bật flag cấu hình có bảo vệ xác thực riêng). Trên `production`, mặc định tắt hoàn toàn `/api/docs` để tránh lộ bề mặt API.

### 6.2. Health Check (`GET /api/health`)
- **Mục đích:** Cung cấp điểm kiểm tra sức khỏe chuẩn cho Docker Compose (`docker/docker-compose.yml`) và Load Balancer/Orchestrator, đảm bảo `frontend` chỉ khởi chạy sau khi `backend` và PostgreSQL đã sẵn sàng phục vụ.
- **Cơ chế:** Thực thi truy vấn nhẹ `SELECT 1` tới PostgreSQL (timeout `< 1000ms`), bỏ qua `JwtAuthGuard` (`@Public()`).
- **Phản hồi:**
  - `200 OK`: `{ "status": "ok", "database": "up", "timestamp": "2026-12-03T11:30:00.000Z" }`
  - `503 Service Unavailable`: `{ "status": "error", "database": "down", "timestamp": "2026-12-03T11:30:00.000Z" }`

### 6.3. Bug State Machine (`ALLOWED_BUG_TRANSITIONS`)
- Bảng chuyển trạng thái hợp lệ `ALLOWED_BUG_TRANSITIONS` được định nghĩa tập trung trong `packages/shared` để **cả Backend Service (`PATCH .../bugs/:bugId/transition`) lẫn Frontend Kanban drag-and-drop** cùng validate đồng bộ:
  - `OPEN` → `IN_PROGRESS`, `WONT_FIX`
  - `IN_PROGRESS` → `FIXED`, `OPEN`, `WONT_FIX`
  - `FIXED` → `VERIFIED`, `REOPENED`
  - `VERIFIED` → `CLOSED`, `REOPENED`
  - `REOPENED` → `IN_PROGRESS`, `WONT_FIX`
  - `WONT_FIX` → `CLOSED`, `REOPENED`
  - `CLOSED` → `REOPENED`
- Mọi chuyển trạng thái ngoài bảng trên bị chặn với `422 BUG_INVALID_TRANSITION` (và rollback thẻ Kanban trên UI).
