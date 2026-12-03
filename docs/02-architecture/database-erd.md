# Thiết kế Cơ sở Dữ liệu & Sơ đồ ERD (Database Design) — SpecTrace

**Phiên bản tài liệu:** 1.0.0  
**Hệ quản trị CSDL:** PostgreSQL 16+  
**ORM:** Drizzle ORM (`drizzle-orm/pg-core`)  
**Tham chiếu:** [requirements-spec.md](file:///d:/Tools/SpecTrace/docs/01-prd/requirements-spec.md), [001-use-drizzle-over-prisma.md](file:///d:/Tools/SpecTrace/docs/03-adr/001-use-drizzle-over-prisma.md)

---

## 1. Quy ước CSDL Cốt lõi (Database Conventions)

1. **Đặt tên:** Toàn bộ tên bảng, cột, enum, index và ràng buộc dùng `snake_case`. Tên bảng ở dạng số nhiều (`users`, `requirements`, `audit_logs`).
2. **Khóa chính (Primary Key):** Toàn bộ khóa chính `id` của 14 bảng dùng **`UUIDv7`** (sinh theo chuẩn RFC 9562 — tuần tự theo thời gian để tránh phân mảnh B-Tree Index như `UUIDv4`, đồng thời chống lộ quy mô/dò IDOR như `SERIAL`), ngoại trừ `project_counters` sử dụng Composite PK `(project_id, entity_type)` chỉ để sinh mã hiển thị (`SPC-REQ-001`, `SPC-TC-001`, `SPC-TR-001`, `SPC-BUG-001`).
3. **Múi giờ (Timezone):** Bắt buộc dùng `TIMESTAMPTZ` (Timestamp with Time Zone) lưu ở **UTC** cho mọi cột thời gian. Tuyệt đối không dùng `TIMESTAMP` (without time zone).
4. **Xóa mềm (Soft Delete) & Partial Unique Index:** Các bảng có xóa mềm (`users`, `projects`, `requirements`, `test_cases`, `test_runs`, `bugs`) có cột `deleted_at TIMESTAMPTZ NULL`. Mọi chỉ mục duy nhất (Unique Index) trên các bảng này (đặc biệt là `users.email` và `projects.key`) bắt buộc dùng **Partial Unique Index**: `UNIQUE (column) WHERE deleted_at IS NULL`.
5. **Tài liệu bán cấu trúc:** Sử dụng `JSONB` cho các bước kiểm thử có thứ tự (`test_cases.steps`), bản chụp Test Case khi tạo Run (`test_results.test_case_snapshot`), bản chụp các bước kiểm thử tại thời điểm QA chấm kết quả (`test_results.steps_snapshot`), kết quả từng bước (`test_results.step_results`), và nhật ký thay đổi (`audit_logs.diff_json`).
6. **Optimistic Locking (`409 RESOURCE_CONFLICT`):** Các bảng thực thể chỉnh sửa đồng thời cao (`requirements`, `test_cases`, `bugs`) duy trì cột `version INTEGER NOT NULL DEFAULT 1` (hoặc đối chiếu `updated_at`). Mọi lệnh `UPDATE` bắt buộc kiểm tra điều kiện khớp trong mệnh đề `WHERE` (ví dụ `WHERE id = $1 AND project_id = $2 AND version = $expectedVersion AND deleted_at IS NULL`); nếu `0` rows được cập nhật, trả về `409 Conflict` (`RESOURCE_CONFLICT`).

---

## 2. Sơ đồ Thực thể Kết hợp (Mermaid ERD)

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "owns"
    users ||--o{ project_members : "joins"
    users ||--o{ notifications : "receives"
    projects ||--o{ project_members : "has"
    projects ||--o{ project_counters : "tracks"
    projects ||--o{ requirements : "contains"
    projects ||--o{ test_cases : "contains"
    projects ||--o{ test_runs : "contains"
    projects ||--o{ bugs : "contains"
    projects ||--o{ audit_logs : "records"
    projects ||--o{ notifications : "scopes"

    requirements ||--o{ requirement_versions : "snapshots"
    requirements ||--o{ req_testcase_links : "linked_in"
    test_cases ||--o{ req_testcase_links : "covers"

    test_runs ||--o{ test_results : "executes"
    test_cases ||--o{ test_results : "instantiated_as"

    test_results ||--o{ bugs : "spawns"
    test_cases ||--o{ bugs : "referenced_by"
    requirements ||--o{ bugs : "related_to"

    users {
        uuid id PK "UUIDv7"
        varchar_255 email UK
        varchar_120 full_name
        text password_hash
        boolean is_active
        timestamptz deleted_at
        timestamptz created_at
        timestamptz updated_at
    }

    refresh_tokens {
        uuid id PK
        uuid user_id FK
        uuid family_id
        varchar_64 token_hash UK
        uuid replaced_by_token_id
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }

    projects {
        uuid id PK
        varchar_10 key UK
        varchar_150 name
        text description
        uuid created_by FK
        timestamptz deleted_at
        timestamptz created_at
        timestamptz updated_at
    }

    project_members {
        uuid id PK
        uuid project_id FK
        uuid user_id FK
        project_role role
        uuid invited_by FK
        timestamptz created_at
        timestamptz updated_at
    }

    project_counters {
        uuid project_id PK_FK
        counter_entity_type entity_type PK
        int last_value
        timestamptz updated_at
    }

    requirements {
        uuid id PK
        uuid project_id FK
        varchar_32 code
        varchar_255 title
        text description
        text acceptance_criteria
        requirement_status status
        priority_level priority
        int version
        uuid created_by FK
        uuid updated_by FK
        timestamptz deleted_at
        timestamptz created_at
        timestamptz updated_at
    }

    requirement_versions {
        uuid id PK
        uuid requirement_id FK
        uuid project_id FK
        int version_number
        varchar_255 title
        text description
        text acceptance_criteria
        requirement_status status
        text change_summary
        uuid changed_by FK
        timestamptz created_at
    }

    test_cases {
        uuid id PK "UUIDv7"
        uuid project_id FK
        varchar_32 code
        varchar_255 title
        text preconditions
        jsonb steps
        test_case_status status
        priority_level priority
        int version "Optimistic Locking"
        uuid created_by FK
        uuid updated_by FK
        timestamptz deleted_at
        timestamptz created_at
        timestamptz updated_at
    }

    req_testcase_links {
        uuid id PK
        uuid project_id FK
        uuid requirement_id FK
        uuid test_case_id FK
        int linked_req_version
        uuid linked_by FK
        timestamptz created_at
        timestamptz updated_at
    }

    test_runs {
        uuid id PK
        uuid project_id FK
        varchar_32 code
        varchar_255 name
        text description
        test_run_status status
        varchar_100 environment
        uuid created_by FK
        timestamptz started_at
        timestamptz completed_at
        timestamptz deleted_at
        timestamptz created_at
        timestamptz updated_at
    }

    test_results {
        uuid id PK "UUIDv7"
        uuid project_id FK
        uuid test_run_id FK
        uuid test_case_id FK
        jsonb test_case_snapshot
        jsonb steps_snapshot
        test_result_status status
        jsonb step_results
        text actual_notes
        varchar_100 environment
        uuid executed_by FK
        timestamptz executed_at
        timestamptz created_at
        timestamptz updated_at
    }

    bugs {
        uuid id PK
        uuid project_id FK
        varchar_32 code
        varchar_255 title
        text description
        text steps_to_reproduce
        text expected_result
        text actual_result
        varchar_100 environment
        bug_severity severity
        bug_status status
        int version "Optimistic Locking"
        uuid test_result_id FK
        uuid test_case_id FK
        uuid requirement_id FK
        uuid reporter_id FK
        uuid assignee_id FK
        timestamptz resolved_at
        timestamptz deleted_at
        timestamptz created_at
        timestamptz updated_at
    }

    audit_logs {
        uuid id PK "UUIDv7"
        uuid project_id FK
        uuid actor_id FK "NULLABLE ON DELETE SET NULL"
        audit_entity_type entity_type
        uuid entity_id
        varchar_32 entity_code
        audit_action action
        jsonb diff_json
        varchar_45 ip_address
        text user_agent
        timestamptz created_at
    }

    notifications {
        uuid id PK "UUIDv7"
        uuid user_id FK
        uuid project_id FK
        notification_type type
        varchar_255 title
        jsonb metadata "Nullable"
        varchar_500 link
        boolean is_read
        timestamptz created_at
    }
```

---

## 3. Định nghĩa PostgreSQL Enums

```sql
CREATE TYPE project_role AS ENUM ('ADMIN', 'BA', 'QA', 'DEV', 'VIEWER');
CREATE TYPE counter_entity_type AS ENUM ('REQ', 'TC', 'TR', 'BUG');
CREATE TYPE requirement_status AS ENUM ('DRAFT', 'REVIEW', 'APPROVED', 'DEPRECATED');
CREATE TYPE priority_level AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');
CREATE TYPE test_case_status AS ENUM ('DRAFT', 'READY', 'NEEDS_REVIEW', 'DEPRECATED');
CREATE TYPE test_run_status AS ENUM ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'ABORTED');
CREATE TYPE test_result_status AS ENUM ('UNTESTED', 'PASS', 'FAIL', 'BLOCKED', 'SKIPPED');
CREATE TYPE bug_severity AS ENUM ('BLOCKER', 'CRITICAL', 'MAJOR', 'MINOR', 'TRIVIAL');
CREATE TYPE bug_status AS ENUM ('OPEN', 'IN_PROGRESS', 'FIXED', 'VERIFIED', 'REOPENED', 'CLOSED', 'WONT_FIX');
CREATE TYPE audit_entity_type AS ENUM (
  'USER', 'PROJECT', 'PROJECT_MEMBER', 'REQUIREMENT', 'TEST_CASE', 'TEST_RUN', 'TEST_RESULT', 'BUG'
);
CREATE TYPE audit_action AS ENUM (
  'CREATE', 'UPDATE', 'DELETE', 'RESTORE', 'STATUS_CHANGE', 'VERSION_BUMP',
  'FLAG_NEEDS_REVIEW', 'LINK', 'UNLINK', 'MEMBER_ADD', 'MEMBER_ROLE_CHANGE',
  'MEMBER_REMOVE', 'LOGIN', 'LOGOUT'
);
CREATE TYPE notification_type AS ENUM (
  'IMPACT_NEEDS_REVIEW', 'TEST_CASE_REVIEWED', 'TEST_RUN_COMPLETED',
  'BUG_CREATED', 'BUG_ASSIGNED', 'BUG_STATUS_CHANGED', 'MEMBER_ADDED'
);
```

---

## 4. Đặc tả Chi tiết Từng Bảng (14 Tables)

> **Lưu ý Khóa chính `UUIDv7`:** Toàn bộ cột `id` (`UUID`) của 14 bảng (trừ `project_counters` dùng Composite PK) sử dụng **`UUIDv7`** sinh ở tầng ứng dụng/ORM trước khi `INSERT` (hoặc hàm DB `uuidv7()`), đảm bảo vừa chống lộ quy mô/IDOR vừa giữ thứ tự tăng dần theo thời gian cho B-Tree Index.

### 4.1. `users`
Lưu trữ thông tin tài khoản người dùng toàn hệ thống.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | Khóa chính người dùng (`UUIDv7`) |
| `email` | `VARCHAR(255)` | NO | - | `Partial UNIQUE (email) WHERE deleted_at IS NULL` | Email đăng nhập duy nhất (lowercase) |
| `full_name` | `VARCHAR(120)` | NO | - | - | Họ và tên hiển thị |
| `password_hash` | `TEXT` | NO | - | - | Chuỗi băm Argon2id |
| `is_active` | `BOOLEAN` | NO | `true` | - | Trạng thái kích hoạt tài khoản |
| `deleted_at` | `TIMESTAMPTZ` | YES | `NULL` | - | Mốc xóa mềm |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm tạo (UTC) |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm cập nhật (UTC) |

### 4.2. `refresh_tokens`
Quản lý Refresh Token đã băm và chuỗi `family_id` để phát hiện tái sử dụng token.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID bản ghi token |
| `user_id` | `UUID` | NO | - | `FK -> users(id) ON DELETE CASCADE` | Chủ sở hữu token |
| `family_id` | `UUID` | NO | - | `NOT NULL` | Nhóm chuỗi rotation của 1 phiên đăng nhập |
| `token_hash` | `VARCHAR(64)` | NO | - | `UNIQUE` | Băm SHA-256 của Refresh Token gốc |
| `replaced_by_token_id` | `UUID` | YES | `NULL` | `FK -> refresh_tokens(id) ON DELETE SET NULL` | Token kế nhiệm khi rotation |
| `expires_at` | `TIMESTAMPTZ` | NO | - | - | Thời điểm hết hạn (7 ngày) |
| `revoked_at` | `TIMESTAMPTZ` | YES | `NULL` | - | Thời điểm bị thu hồi (`NULL` = đang hiệu lực) |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm cấp phát (UTC) |

### 4.3. `projects`
Quản lý không gian làm việc dự án.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID dự án |
| `key` | `VARCHAR(10)` | NO | - | `Partial UNIQUE (WHERE deleted_at IS NULL)`, `CHECK (key ~ '^[A-Z][A-Z0-9]{1,9}$')` | Tiền tố mã định danh (VD: `SPC`) |
| `name` | `VARCHAR(150)` | NO | - | - | Tên dự án |
| `description` | `TEXT` | YES | `NULL` | - | Mô tả dự án |
| `created_by` | `UUID` | NO | - | `FK -> users(id) ON DELETE RESTRICT` | Người khởi tạo dự án |
| `deleted_at` | `TIMESTAMPTZ` | YES | `NULL` | - | Mốc xóa mềm |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm tạo (UTC) |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm cập nhật (UTC) |

### 4.4. `project_members`
Bảng trung gian gán quyền RBAC theo từng Project.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID thành viên trong dự án |
| `project_id` | `UUID` | NO | - | `FK -> projects(id) ON DELETE CASCADE` | Dự án |
| `user_id` | `UUID` | NO | - | `FK -> users(id) ON DELETE CASCADE` | Người dùng |
| `role` | `project_role` | NO | - | - | Vai trò (`ADMIN`/`BA`/`QA`/`DEV`/`VIEWER`) |
| `invited_by` | `UUID` | YES | `NULL` | `FK -> users(id) ON DELETE SET NULL` | Người mời |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Ngày tham gia (UTC) |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Ngày đổi vai trò (UTC) |
| *Ràng buộc duy nhất:* | `UNIQUE (project_id, user_id)` | | | | Mỗi user giữ đúng 1 role trong 1 Project |

### 4.5. `project_counters`
Bộ đếm nguyên tử sinh mã tuần tự chống Race Condition.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `project_id` | `UUID` | NO | - | `PK (composite)`, `FK -> projects(id) ON DELETE CASCADE` | ID dự án |
| `entity_type` | `counter_entity_type` | NO | - | `PK (composite)` | Loại thực thể (`REQ`, `TC`, `TR`, `BUG`) |
| `last_value` | `INTEGER` | NO | `0` | `CHECK (last_value >= 0)` | Số thứ tự đã cấp phát gần nhất |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Mốc tăng gần nhất (UTC) |

**Cơ chế Atomic Increment (PostgreSQL Row-Level Lock):**
```sql
INSERT INTO project_counters (project_id, entity_type, last_value, updated_at)
VALUES ($1, $2, 1, NOW())
ON CONFLICT (project_id, entity_type)
DO UPDATE SET
  last_value = project_counters.last_value + 1,
  updated_at = NOW()
RETURNING last_value;
```
PostgreSQL tự động khóa hàng (row-level lock) tại bước `ON CONFLICT DO UPDATE` cho đến khi transaction commit hoặc rollback, đảm bảo 100% không trùng số ngay cả khi hàng chục request chạy song song.

### 4.6. `requirements`
Lưu trữ phiên bản hiện hành của đặc tả yêu cầu.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID Requirement |
| `project_id` | `UUID` | NO | - | `FK -> projects(id) ON DELETE CASCADE` | Dự án sở hữu |
| `code` | `VARCHAR(32)` | NO | - | `Partial UNIQUE (project_id, code) WHERE deleted_at IS NULL` | Mã định danh (VD: `SPC-REQ-001`) |
| `title` | `VARCHAR(255)` | NO | - | - | Tiêu đề Requirement |
| `description` | `TEXT` | NO | `''` | - | Nội dung đặc tả Markdown |
| `acceptance_criteria` | `TEXT` | YES | `NULL` | - | Tiêu chí nghiệm thu Markdown |
| `status` | `requirement_status` | NO | `'DRAFT'` | - | Trạng thái vòng đời |
| `priority` | `priority_level` | NO | `'MEDIUM'` | - | Độ ưu tiên |
| `version` | `INTEGER` | NO | `1` | `CHECK (version >= 1)` | Số phiên bản hiện hành (dùng cho Optimistic Locking) |
| `created_by` | `UUID` | NO | - | `FK -> users(id) ON DELETE RESTRICT` | Người tạo |
| `updated_by` | `UUID` | NO | - | `FK -> users(id) ON DELETE RESTRICT` | Người cập nhật gần nhất |
| `deleted_at` | `TIMESTAMPTZ` | YES | `NULL` | - | Mốc xóa mềm |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm tạo (UTC) |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm cập nhật (UTC) |

### 4.7. `requirement_versions`
Kho lưu trữ snapshot bất biến cho mọi phiên bản lịch sử của Requirement.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID snapshot phiên bản |
| `requirement_id` | `UUID` | NO | - | `FK -> requirements(id) ON DELETE CASCADE` | Requirement gốc |
| `project_id` | `UUID` | NO | - | `FK -> projects(id) ON DELETE CASCADE` | Dự án (denormalized để query nhanh & anti-IDOR) |
| `version_number` | `INTEGER` | NO | - | `CHECK (version_number >= 1)` | Số thứ tự phiên bản (`1, 2, 3...`) |
| `title` | `VARCHAR(255)` | NO | - | - | Tiêu đề tại phiên bản này |
| `description` | `TEXT` | NO | - | - | Nội dung Markdown tại phiên bản này |
| `acceptance_criteria` | `TEXT` | YES | `NULL` | - | Tiêu chí nghiệm thu tại phiên bản này |
| `status` | `requirement_status` | NO | - | - | Trạng thái tại thời điểm lưu |
| `change_summary` | `TEXT` | YES | `NULL` | - | Ghi chú tóm tắt lý do thay đổi của BA |
| `changed_by` | `UUID` | NO | - | `FK -> users(id) ON DELETE RESTRICT` | Người thực hiện phiên bản này |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm tạo phiên bản (UTC) |
| *Ràng buộc duy nhất:* | `UNIQUE (requirement_id, version_number)` | | | | Đảm bảo không trùng số phiên bản trên 1 Requirement |

### 4.8. `test_cases`
Lưu trữ kịch bản kiểm thử cùng các bước kiểm thử dạng `JSONB`.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID Test Case |
| `project_id` | `UUID` | NO | - | `FK -> projects(id) ON DELETE CASCADE` | Dự án sở hữu |
| `code` | `VARCHAR(32)` | NO | - | `Partial UNIQUE (project_id, code) WHERE deleted_at IS NULL` | Mã định danh (VD: `SPC-TC-001`) |
| `title` | `VARCHAR(255)` | NO | - | - | Tên Test Case |
| `preconditions` | `TEXT` | YES | `NULL` | - | Tiền điều kiện trước khi chạy test |
| `steps` | `JSONB` | NO | `'[]'::jsonb` | - | Mảng các bước kiểm thử có thứ tự |
| `status` | `test_case_status` | NO | `'DRAFT'` | - | `DRAFT`, `READY`, `NEEDS_REVIEW`, `DEPRECATED` |
| `priority` | `priority_level` | NO | `'MEDIUM'` | - | Độ ưu tiên |
| `version` | `INTEGER` | NO | `1` | `CHECK (version >= 1)` | Số phiên bản phục vụ Optimistic Locking (`RESOURCE_CONFLICT`) |
| `created_by` | `UUID` | NO | - | `FK -> users(id) ON DELETE RESTRICT` | Người tạo |
| `updated_by` | `UUID` | NO | - | `FK -> users(id) ON DELETE RESTRICT` | Người cập nhật gần nhất |
| `deleted_at` | `TIMESTAMPTZ` | YES | `NULL` | - | Mốc xóa mềm |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm tạo (UTC) |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm cập nhật (UTC) |

### 4.9. `req_testcase_links`
Bảng liên kết nhiều-nhiều giữa Requirement và Test Case, theo dõi phiên bản Requirement mà Test Case đã đối chiếu lần cuối.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID liên kết |
| `project_id` | `UUID` | NO | - | `FK -> projects(id) ON DELETE CASCADE` | Dự án sở hữu |
| `requirement_id` | `UUID` | NO | - | `FK -> requirements(id) ON DELETE CASCADE` | ID Requirement |
| `test_case_id` | `UUID` | NO | - | `FK -> test_cases(id) ON DELETE CASCADE` | ID Test Case |
| `linked_req_version` | `INTEGER` | NO | `1` | `CHECK (linked_req_version >= 1)` | Phiên bản Requirement mà TC đã review gần nhất |
| `linked_by` | `UUID` | NO | - | `FK -> users(id) ON DELETE RESTRICT` | Người tạo/xác nhận liên kết |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm liên kết (UTC) |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm đồng bộ `linked_req_version` (UTC) |
| *Ràng buộc duy nhất:* | `UNIQUE (requirement_id, test_case_id)` | | | | Không cho phép liên kết trùng cặp REQ–TC |

### 4.10. `test_runs`
Đợt thực thi kiểm thử theo bản dựng hoặc sprint.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID Test Run |
| `project_id` | `UUID` | NO | - | `FK -> projects(id) ON DELETE CASCADE` | Dự án sở hữu |
| `code` | `VARCHAR(32)` | NO | - | `Partial UNIQUE (project_id, code) WHERE deleted_at IS NULL` | Mã định danh (VD: `SPC-TR-001`) |
| `name` | `VARCHAR(255)` | NO | - | - | Tên đợt kiểm thử |
| `description` | `TEXT` | YES | `NULL` | - | Ghi chú phạm vi test run |
| `status` | `test_run_status` | NO | `'PLANNED'` | - | `PLANNED`, `IN_PROGRESS`, `COMPLETED`, `ABORTED` |
| `environment` | `VARCHAR(100)` | YES | `NULL` | - | Môi trường mặc định (VD: `Staging v1.4`) |
| `created_by` | `UUID` | NO | - | `FK -> users(id) ON DELETE RESTRICT` | Người khởi tạo |
| `started_at` | `TIMESTAMPTZ` | YES | `NULL` | - | Thời điểm bắt đầu chạy kết quả đầu tiên (UTC) |
| `completed_at` | `TIMESTAMPTZ` | YES | `NULL` | - | Thời điểm đóng Test Run (UTC) |
| `deleted_at` | `TIMESTAMPTZ` | YES | `NULL` | - | Mốc xóa mềm |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm tạo (UTC) |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm cập nhật (UTC) |

### 4.11. `test_results`
Kết quả thực thi từng Test Case trong một Test Run, chứa snapshot bất biến của Test Case tại thời điểm chạy.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID kết quả kiểm thử |
| `project_id` | `UUID` | NO | - | `FK -> projects(id) ON DELETE CASCADE` | Dự án sở hữu |
| `test_run_id` | `UUID` | NO | - | `FK -> test_runs(id) ON DELETE CASCADE` | Đợt kiểm thử cha |
| `test_case_id` | `UUID` | NO | - | `FK -> test_cases(id) ON DELETE RESTRICT` | Test Case nguồn |
| `test_case_snapshot` | `JSONB` | NO | - | - | Bản chụp `{ code, title, preconditions, steps }` lúc tạo Run |
| `steps_snapshot` | `JSONB` | NO | `'[]'::jsonb` | - | Bản chụp đóng băng mảng các bước kiểm thử tại thời điểm QA chấm kết quả |
| `status` | `test_result_status` | NO | `'UNTESTED'` | - | `UNTESTED`, `PASS`, `FAIL`, `BLOCKED`, `SKIPPED` |
| `step_results` | `JSONB` | NO | `'[]'::jsonb` | - | Mảng kết quả chi tiết từng bước |
| `actual_notes` | `TEXT` | YES | `NULL` | - | Ghi chú thực tế khi chạy test |
| `environment` | `VARCHAR(100)` | YES | `NULL` | - | Môi trường ghi nhận (ghi đè môi trường Run nếu khác) |
| `executed_by` | `UUID` | YES | `NULL` | `FK -> users(id) ON DELETE SET NULL` | QA thực thi chấm kết quả |
| `executed_at` | `TIMESTAMPTZ` | YES | `NULL` | - | Thời điểm thực thi (UTC) |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm tạo (UTC) |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm cập nhật (UTC) |
| *Ràng buộc duy nhất:* | `UNIQUE (test_run_id, test_case_id)` | | | | Mỗi Test Case xuất hiện tối đa 1 lần trong 1 Test Run |

### 4.12. `bugs`
Quản lý lỗi phần mềm, hỗ trợ liên kết ngược trực tiếp về `test_result_id`, `test_case_id` và `requirement_id`.

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID Bug |
| `project_id` | `UUID` | NO | - | `FK -> projects(id) ON DELETE CASCADE` | Dự án sở hữu |
| `code` | `VARCHAR(32)` | NO | - | `Partial UNIQUE (project_id, code) WHERE deleted_at IS NULL` | Mã định danh (VD: `SPC-BUG-001`) |
| `title` | `VARCHAR(255)` | NO | - | - | Tiêu đề lỗi |
| `description` | `TEXT` | NO | `''` | - | Mô tả bổ sung (Markdown) |
| `steps_to_reproduce` | `TEXT` | NO | `''` | - | Các bước tái hiện lỗi |
| `expected_result` | `TEXT` | YES | `NULL` | - | Kết quả mong đợi |
| `actual_result` | `TEXT` | YES | `NULL` | - | Kết quả thực tế ghi nhận |
| `environment` | `VARCHAR(100)` | YES | `NULL` | - | Môi trường phát sinh lỗi |
| `severity` | `bug_severity` | NO | `'MAJOR'` | - | `BLOCKER`, `CRITICAL`, `MAJOR`, `MINOR`, `TRIVIAL` |
| `status` | `bug_status` | NO | `'OPEN'` | - | Trạng thái vòng đời Bug |
| `version` | `INTEGER` | NO | `1` | `CHECK (version >= 1)` | Số phiên bản phục vụ Optimistic Locking (`RESOURCE_CONFLICT`) |
| `test_result_id` | `UUID` | YES | `NULL` | `FK -> test_results(id) ON DELETE SET NULL` | Test Result `FAIL` sinh ra Bug (1-Click) |
| `test_case_id` | `UUID` | YES | `NULL` | `FK -> test_cases(id) ON DELETE SET NULL` | Test Case liên quan |
| `requirement_id` | `UUID` | YES | `NULL` | `FK -> requirements(id) ON DELETE SET NULL` | Requirement bị ảnh hưởng |
| `reporter_id` | `UUID` | NO | - | `FK -> users(id) ON DELETE RESTRICT` | Người báo cáo Bug |
| `assignee_id` | `UUID` | YES | `NULL` | `FK -> users(id) ON DELETE SET NULL` | Developer được giao xử lý |
| `resolved_at` | `TIMESTAMPTZ` | YES | `NULL` | - | Thời điểm chuyển `FIXED`/`CLOSED`/`WONT_FIX` (UTC) |
| `deleted_at` | `TIMESTAMPTZ` | YES | `NULL` | - | Mốc xóa mềm |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm tạo (UTC) |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm cập nhật (UTC) |

### 4.13. `audit_logs`
Nhật ký kiểm toán bất biến (Append-only).

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID log (`UUIDv7`) |
| `project_id` | `UUID` | YES | `NULL` | `FK -> projects(id) ON DELETE CASCADE` | `NULL` với sự kiện cấp User (`LOGIN`) |
| `actor_id` | `UUID` | YES | `NULL` | `FK -> users(id) ON DELETE SET NULL` | Người thực hiện hành động (giữ lịch sử nếu xóa User) |
| `entity_type` | `audit_entity_type` | NO | - | - | Loại đối tượng tác động |
| `entity_id` | `UUID` | NO | - | - | UUID đối tượng tác động |
| `entity_code` | `VARCHAR(32)` | YES | `NULL` | - | Mã đọc nhanh (`SPC-REQ-001`, `SPC-BUG-004`) |
| `action` | `audit_action` | NO | - | - | Hành động thực hiện |
| `diff_json` | `JSONB` | NO | `'{}'::jsonb` | - | Chi tiết thay đổi hoặc metadata impact |
| `ip_address` | `VARCHAR(45)` | YES | `NULL` | - | IP client (IPv4/IPv6) |
| `user_agent` | `TEXT` | YES | `NULL` | - | User-Agent trình duyệt |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm ghi nhận (UTC) |

### 4.14. `notifications`
Lưu trữ lịch sử thông báo bền vững theo từng người dùng trước khi phát SSE (đảm bảo user offline không mất thông báo khi đăng nhập lại).

| Cột | Kiểu PostgreSQL | Null | Mặc định | Ràng buộc / FK | Mô tả |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `UUID` | NO | `UUIDv7` | `PK` | ID thông báo (`UUIDv7`) |
| `user_id` | `UUID` | NO | - | `FK -> users(id) ON DELETE CASCADE` | Người nhận thông báo |
| `project_id` | `UUID` | NO | - | `FK -> projects(id) ON DELETE CASCADE` | Dự án phát sinh thông báo |
| `type` | `notification_type` | NO | - | - | Loại thông báo |
| `title` | `VARCHAR(255)` | NO | - | - | Nội dung tóm tắt tiếng Anh mặc định (dùng làm fallback khi thiếu key/metadata) |
| `metadata` | `JSONB` | YES | `NULL` | - | Tham số động phục vụ render i18n trên Frontend theo `type` (VD: `{ "code": "SPC-REQ-001", "version": 2, "impactedCount": 3 }`) |
| `link` | `VARCHAR(500)` | YES | `NULL` | - | Đường dẫn điều hướng nội bộ (VD: `/projects/:id/test-cases?status=NEEDS_REVIEW`) |
| `is_read` | `BOOLEAN` | NO | `false` | - | Trạng thái đã đọc (`true`/`false`) |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | - | Thời điểm tạo thông báo (UTC) |

**Quy tắc luồng Notification:** Luôn **ghi bản ghi vào bảng `notifications` trước** (trong `db.transaction()`) → **bắn SSE sau khi commit** để đồng bộ real-time cho client đang online và giữ lại lịch sử cho client offline.

---

### 4.15. Bảng Quy tắc `ON DELETE` Chuẩn hóa (Bảo toàn Dữ liệu Lịch sử)

| Khóa ngoại (FK) | Hành vi `ON DELETE` | Lý do nghiệp vụ |
| :--- | :--- | :--- |
| `bugs.test_result_id` | `ON DELETE SET NULL` *(nullable)* | Hỗ trợ tạo Bug độc lập và đảm bảo xóa Test Run không làm mất Bug lịch sử |
| `bugs.test_case_id` / `bugs.requirement_id` | `ON DELETE SET NULL` *(nullable)* | Bảo toàn Bug ngay cả khi Test Case / Requirement nguồn bị xóa |
| `audit_logs.actor_id` | `ON DELETE SET NULL` *(nullable)* | Xóa User không làm mất dấu vết kiểm toán lịch sử hệ thống |
| `test_results.executed_by` | `ON DELETE SET NULL` *(nullable)* | Xóa User không làm mất lịch sử kết quả chạy test |
| `test_results.test_case_id` | `ON DELETE RESTRICT` | Không cho hard-delete Test Case đã có lịch sử chạy test (chỉ soft-delete) |
| `notifications.user_id` / `project_id` | `ON DELETE CASCADE` | Dọn dẹp hộp thư thông báo khi xóa vĩnh viễn User hoặc Project |

---

## 5. Cấu trúc JSONB Chuẩn (Validated bằng Zod)

### 5.1. `test_cases.steps`
```json
[
  {
    "id": "8b7a5e20-6f10-4a88-9b7a-112233445566",
    "order": 1,
    "action": "Mo man hinh Checkout va chon phuong thuc thanh toan VNPAY",
    "expectedResult": "Hien thi QR code va tong tien dung voi don hang"
  }
]
```

### 5.2. `test_results.test_case_snapshot`
```json
{
  "code": "SPC-TC-005",
  "title": "Thanh toan don hang voi ma giam gia 20%",
  "preconditions": "User da dang nhap va co san pham trong gio hang",
  "steps": [
    {
      "id": "8b7a5e20-6f10-4a88-9b7a-112233445566",
      "order": 1,
      "action": "Nhap ma GIAM20 va bam Ap dung",
      "expectedResult": "Tong tien giam dung 20%"
    }
  ]
}
```

### 5.3. `test_results.step_results`
```json
[
  {
    "stepId": "8b7a5e20-6f10-4a88-9b7a-112233445566",
    "status": "FAIL",
    "actualResult": "He thong tra ve HTTP 500 Internal Server Error"
  }
]
```

### 5.4. `audit_logs.diff_json`
```json
{
  "before": { "version": 1, "status": "APPROVED" },
  "after": { "version": 2, "status": "APPROVED" },
  "impact": { "flaggedTestCaseIds": ["..."], "flaggedCount": 3 }
}
```

### 5.5. `notifications.metadata`
```json
{
  "code": "SPC-REQ-001",
  "version": 2,
  "impactedCount": 3
}
```

---

## 6. Chiến lược Đánh Index (Composite, Partial & `pg_trgm` GIN Indexes)

> **Bắt buộc bật Extension `pg_trgm`:** Migration đầu tiên (`0000_init.sql`) phải chạy `CREATE EXTENSION IF NOT EXISTS pg_trgm;` để phục vụ tìm kiếm mờ/tức thì cho Command Palette (`Ctrl+K`).

Tất cả các truy vấn chính trong SpecTrace đều lọc theo `project_id` và `deleted_at IS NULL`. Hệ thống áp dụng các index sau:

| Bảng | Tên Index | Định nghĩa SQL / Cột | Mục đích tối ưu |
| :--- | :--- | :--- | :--- |
| `users` | `uidx_users_email_active` | `UNIQUE (email) WHERE deleted_at IS NULL` | Chống xung đột email khi tài khoản cũ đã xóa mềm |
| `refresh_tokens` | `idx_refresh_tokens_family` | `(family_id)` | Thu hồi hàng loạt khi phát hiện Reuse Attack |
| `refresh_tokens` | `idx_refresh_tokens_user_active` | `(user_id, expires_at) WHERE revoked_at IS NULL` | Tìm token còn hiệu lực của user |
| `projects` | `uidx_projects_key_active` | `UNIQUE (key) WHERE deleted_at IS NULL` | Đảm bảo `key` duy nhất khi chưa xóa mềm |
| `project_members` | `idx_project_members_user` | `(user_id, project_id)` | Lấy danh sách Project của 1 User nhanh chóng |
| `requirements` | `uidx_req_project_code_active` | `UNIQUE (project_id, code) WHERE deleted_at IS NULL` | Chống trùng mã & lookup nhanh theo `code` |
| `requirements` | `idx_req_code_btree` | `BTREE (code) WHERE deleted_at IS NULL` | Tìm kiếm chính xác/prefix theo mã trên Command Palette (`Ctrl+K`) |
| `requirements` | `idx_req_title_trgm` | `GIN (title gin_trgm_ops)` | Tìm kiếm `ILIKE` / fuzzy theo tiêu đề trên Command Palette (`Ctrl+K`) |
| `requirements` | `idx_req_project_status_updated` | `(project_id, status, updated_at DESC) WHERE deleted_at IS NULL` | Phân trang, lọc bảng Requirements |
| `test_cases` | `uidx_tc_project_code_active` | `UNIQUE (project_id, code) WHERE deleted_at IS NULL` | Lookup nhanh theo `SPC-TC-XXX` |
| `test_cases` | `idx_tc_code_btree` | `BTREE (code) WHERE deleted_at IS NULL` | Tìm kiếm theo mã `SPC-TC-*` trên Command Palette (`Ctrl+K`) |
| `test_cases` | `idx_tc_title_trgm` | `GIN (title gin_trgm_ops)` | Tìm kiếm `ILIKE` / fuzzy theo tiêu đề trên Command Palette (`Ctrl+K`) |
| `test_cases` | `idx_tc_project_status_updated` | `(project_id, status, updated_at DESC) WHERE deleted_at IS NULL` | Lọc nhanh hàng đợi `NEEDS_REVIEW` |
| `req_testcase_links` | `idx_links_project_tc` | `(project_id, test_case_id)` | Join ngược từ Test Case sang Requirement |
| `req_testcase_links` | `idx_links_project_req` | `(project_id, requirement_id)` | Impact Analysis & Traceability Matrix |
| `test_runs` | `uidx_tr_project_code_active` | `UNIQUE (project_id, code) WHERE deleted_at IS NULL` | Lookup theo `SPC-TR-XXX` |
| `test_results` | `idx_results_run_status` | `(test_run_id, status)` | Đếm Pass/Fail theo Test Run trên Dashboard |
| `test_results` | `idx_results_tc_executed` | `(project_id, test_case_id, executed_at DESC)` | Lấy kết quả chạy gần nhất cho RTM (Lateral / Window `ROW_NUMBER()`) |
| `bugs` | `uidx_bugs_project_code_active` | `UNIQUE (project_id, code) WHERE deleted_at IS NULL` | Lookup theo `SPC-BUG-001` |
| `bugs` | `idx_bugs_code_btree` | `BTREE (code) WHERE deleted_at IS NULL` | Tìm kiếm theo mã `SPC-BUG-*` trên Command Palette (`Ctrl+K`) |
| `bugs` | `idx_bugs_title_trgm` | `GIN (title gin_trgm_ops)` | Tìm kiếm `ILIKE` / fuzzy theo tiêu đề trên Command Palette (`Ctrl+K`) |
| `bugs` | `idx_bugs_project_status_sev` | `(project_id, status, severity, updated_at DESC) WHERE deleted_at IS NULL` | Kanban & lọc Bug theo mức độ nghiêm trọng |
| `bugs` | `idx_bugs_test_result` | `(test_result_id) WHERE deleted_at IS NULL` | Hiển thị Bug liên kết trên dòng Test Result |
| `audit_logs` | `idx_audit_project_created` | `(project_id, created_at DESC)` | Phân trang Audit Log theo dòng thời gian |
| `audit_logs` | `idx_audit_entity` | `(project_id, entity_type, entity_id, created_at DESC)` | Xem lịch sử thay đổi của 1 thực thể cụ thể |
| `notifications` | `idx_notifications_user_unread_created` | `(user_id, is_read, created_at DESC)` | Query chuông thông báo và đếm số lượng unread cực nhanh |

---

## 7. Chiến lược Tránh N+1 Query (Anti-N+1 Patterns)

1. **Traceability Matrix (RTM) Loading (Tối đa 3–4 batched queries cố định bất kể số hàng):**
   - Query 1: Phân trang danh sách `requirements` (`limit <= 100`) kèm đếm `total`.
   - Query 2: Dùng `inArray(reqTestcaseLinks.requirementId, reqIds)` join `test_cases` để gom toàn bộ Test Case liên kết trong page hiện tại.
   - Query 3: Dùng PostgreSQL `DISTINCT ON (test_case_id)` (hoặc CTE `ROW_NUMBER() OVER (PARTITION BY test_case_id ORDER BY executed_at DESC NULLS LAST)`) với `inArray(testResults.testCaseId, tcIds)` để lấy **kết quả chạy gần nhất** cho toàn bộ Test Case trong 1 query duy nhất.
   - Query 4: Dùng `inArray` trên `bugs` (`WHERE deleted_at IS NULL AND status NOT IN ('CLOSED', 'WONT_FIX')`) gom theo `requirement_id` và `test_case_id`.
   - Ghép cấu trúc cây `Requirement -> TestCases -> LatestResult & OpenBugs` bằng `Map<string, ...>` trong bộ nhớ O(N).
2. **Dashboard Aggregates:** Sử dụng các câu lệnh SQL `COUNT(*) FILTER (WHERE ...)` và `GROUP BY` trực tiếp trong PostgreSQL thay vì kéo toàn bộ rows về Node.js để `.filter().length`.
3. **Cấm Query trong Vòng lặp:** Tuyệt đối không viết `for (const item of items) { await db.select()... }` ở tầng Service hay Repository.
