# Luồng Nghiệp vụ Chính (User Flows & Sequence Diagrams) — SpecTrace

**Phiên bản tài liệu:** 1.0.0  
**Trạng thái:** Approved (Single Source of Truth)  
**Tham chiếu:** [requirements-spec.md](file:///d:/Tools/SpecTrace/docs/01-prd/requirements-spec.md), [rbac-matrix.md](file:///d:/Tools/SpecTrace/docs/01-prd/rbac-matrix.md)

---

## 1. Luồng Xác thực, Làm mới Token & Phát hiện Tái sử dụng (Auth & Refresh Rotation)

Luồng này đảm bảo Access Token có vòng đời ngắn (15 phút trong bộ nhớ trình duyệt) kết hợp Refresh Token xoay vòng (7 ngày trong `HttpOnly` Cookie) và tự động thu hồi toàn bộ chuỗi phiên nếu phát hiện token cũ bị dùng lại.

```mermaid
sequenceDiagram
    autonumber
    actor U as "User (Browser)"
    participant W as "Next.js Web App"
    participant A as "NestJS Auth API"
    participant DB as "PostgreSQL (users & refresh_tokens)"

    U->>W: Nhap email + password, bam Login
    W->>A: POST /api/v1/auth/login
    A->>DB: Tim user theo email (lowercase)
    DB-->>A: Tra ve user + password_hash
    A->>A: Verify Argon2id password
    A->>DB: Transaction: Tao refresh_token (SHA-256 hash, family_id) + audit_logs (LOGIN)
    A-->>W: 200 OK { accessToken } + Set-Cookie spectrace_refresh (HttpOnly, 7d)
    W->>W: Luu accessToken vao memory store (Zustand)

    Note over W,A: Sau 15 phut, Access Token het han khi goi API
    W->>A: GET /api/v1/projects/:id/requirements (Bearer expired)
    A-->>W: 401 AUTH_TOKEN_EXPIRED
    W->>A: POST /api/v1/auth/refresh (tu dong gui Cookie spectrace_refresh)
    A->>DB: Tim refresh_token theo SHA-256(cookie)

    alt Token hop le & chua thu hoi (revoked_at IS NULL)
        A->>DB: Transaction: Danh dau token cu revoked_at = NOW(), tao token moi cung family_id
        A-->>W: 200 OK { newAccessToken } + Set-Cookie refresh token moi
        W->>A: Retry request ban dau voi newAccessToken
        A-->>W: 200 OK Data
    else Token da bi thu hoi truoc do (Token Reuse Attack)
        A->>DB: Thu hoi TOAN BO token co cung family_id
        A-->>W: 401 AUTH_TOKEN_REUSED + Clear Cookie
        W->>U: Chuyen huong ve /login & thong bao phien bi thu hoi
    end
```

---

## 2. Luồng Cốt lõi 1: Cập nhật Requirement → Gắn cờ Test Case → SSE Realtime

Đây là luồng nghiệp vụ trung tâm giúp SpecTrace loại bỏ tình trạng *Requirement Drift*. Toàn bộ cập nhật DB diễn ra trong **1 PostgreSQL Transaction duy nhất**, và thông báo SSE chỉ phát đi **sau khi commit thành công**.

```mermaid
sequenceDiagram
    autonumber
    actor BA as "Business Analyst (BA)"
    actor QA as "QA Engineer (Dang mo Web)"
    participant W_BA as "Web Client (BA)"
    participant API as "NestJS RequirementService"
    participant DB as "PostgreSQL (ACID Transaction)"
    participant SSE as "SSE Event Bus"
    participant W_QA as "Web Client (QA)"

    BA->>W_BA: Sua noi dung SPC-REQ-001 (v1 -> v2) & bam Save
    W_BA->>API: PATCH /api/v1/projects/:id/requirements/:reqId { title, description, expectedVersion: 1 }
    API->>API: ProjectRoleGuard xac minh role BA/ADMIN

    API->>DB: BEGIN TRANSACTION
    API->>DB: UPDATE requirements SET version = 2, ... WHERE id = :reqId AND project_id = :pid AND version = 1
    alt Khong khop version (Co nguoi sua truoc)
        DB-->>API: 0 rows updated
        API->>DB: ROLLBACK
        API-->>W_BA: 409 REQ_VERSION_CONFLICT { currentVersion: 2 }
    else Cap nhat thanh cong
        API->>DB: INSERT INTO requirement_versions (version_number = 2, snapshot...)
        API->>DB: UPDATE test_cases SET status = 'NEEDS_REVIEW' WHERE id IN (SELECT test_case_id FROM req_testcase_links...) AND status != 'DEPRECATED' RETURNING id, code
        API->>DB: INSERT INTO audit_logs (VERSION_BUMP + FLAG_NEEDS_REVIEW)
        API->>DB: COMMIT TRANSACTION

        Note over API,SSE: Chi emit SSE sau khi COMMIT thanh cong
        API->>SSE: emit(projectId, "requirement.updated_impact", { reqCode: "SPC-REQ-001", newVersion: 2, flaggedCount: 3 })
        API-->>W_BA: 200 OK { requirement v2, impactedTestCasesCount: 3 }

        SSE-->>W_QA: Push SSE event requirement.updated_impact
        W_QA->>W_QA: Hien Toast canh bao & invalidate TanStack Query ["test-cases", projectId]
        QA->>W_QA: Mo Impact Queue -> Xem Diff (v1 vs v2) -> Sua Test Case -> Bam Mark as Reviewed
        W_QA->>API: POST /api/v1/projects/:id/test-cases/:tcId/acknowledge-review
        API->>DB: Transaction: Set TC status = 'READY', update linked_req_version = 2, log audit
        API-->>W_QA: 200 OK { status: "READY" }
    end
```

---

## 3. Luồng Cốt lõi 2: Thực thi Test Run → Fail → Tạo Bug 1-Click → Fix → Verify

Luồng khép kín từ kiểm thử đến sửa lỗi và xác minh lại mà không làm mất ngữ cảnh phiên bản bước kiểm thử.

### 3.1. Sơ đồ Luồng Tổng thể (End-to-End Flow)

```mermaid
flowchart TD
    S1["QA tao Test Run (SPC-TR-001)"] --> S2["DB dong bang test_case_snapshot vao test_results"]
    S2 --> S3["QA chay tung buoc kiem thu trong Execution Runner"]
    S3 -->|"Tat ca buoc dat"| P1["Cham ket qua: PASS"]
    S3 -->|"Co buoc loi"| F1["Cham ket qua: FAIL + nhap actual_notes & environment"]
    F1 --> B1["QA bam nut Create Bug (1-Click) tren Test Result FAIL"]
    B1 --> B2["Slide-over Drawer mo san Title, Steps, Expected/Actual, test_result_id, requirement_id"]
    B2 --> B3["API sinh ma SPC-BUG-001 (OPEN) & lien ket nguoc ve test_result_id"]
    B3 --> D1["Developer nhan Bug tren Kanban/Table -> Chuyen IN_PROGRESS"]
    D1 --> D2["Developer sua code & chuyen trang thai FIXED"]
    D2 --> Q1["QA nhan thong bao SSE -> Tao hoac chay lai Test Run xac minh"]
    Q1 -->|"Van loi"| Q2["QA chuyen Bug -> REOPENED"]
    Q2 --> D1
    Q1 -->|"Het loi"| Q3["QA chuyen Bug -> VERIFIED -> CLOSED"]
```

### 3.2. Biểu đồ Trạng thái Vòng đời Bug (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> OPEN : "QA / BA / DEV / ADMIN tao Bug"
    OPEN --> IN_PROGRESS : "DEV / ADMIN nhan xu ly"
    OPEN --> WONT_FIX : "DEV / QA / ADMIN tu choi sua"

    IN_PROGRESS --> FIXED : "DEV / ADMIN hoan tat sua"
    IN_PROGRESS --> OPEN : "DEV / ADMIN tra lai hang doi"
    IN_PROGRESS --> WONT_FIX : "DEV / ADMIN khong sua"

    FIXED --> VERIFIED : "QA / ADMIN xac nhan da sua"
    FIXED --> REOPENED : "QA / ADMIN kiem tra van loi"

    REOPENED --> IN_PROGRESS : "DEV / ADMIN xu ly lai"
    REOPENED --> WONT_FIX : "DEV / QA / ADMIN khong sua"

    VERIFIED --> CLOSED : "QA / ADMIN dong Bug"
    VERIFIED --> REOPENED : "QA / ADMIN phat hien tai xuat hien"

    WONT_FIX --> CLOSED : "QA / ADMIN dong ho so"
    WONT_FIX --> REOPENED : "QA / BA / ADMIN yeu cau mo lai"

    CLOSED --> REOPENED : "QA / BA / ADMIN mo lai khi regression"
```

### 3.3. Chi tiết Chuỗi Tương tác Tạo Bug 1-Click (`sequenceDiagram`)

```mermaid
sequenceDiagram
    autonumber
    actor QA as "QA Engineer"
    participant UI as "Test Run Execution UI"
    participant API as "NestJS BugService"
    participant DB as "PostgreSQL"
    participant SSE as "SSE Event Bus"

    QA->>UI: Cham Step 2 = FAIL, Result = FAIL
    UI->>API: PATCH /api/v1/projects/:pid/test-results/:resId { status: "FAIL", stepResults, actualNotes }
    API->>DB: Transaction: Update test_results & test_runs (IN_PROGRESS), write audit_logs
    API-->>UI: 200 OK (Hien nut "Create Bug" tren dong FAIL)

    QA->>UI: Nhan nut "Create Bug"
    UI->>UI: Mo Slide-over Drawer pre-fill tu test_case_snapshot + actualNotes
    QA->>UI: Chinh Severity = CRITICAL, Assignee = DEV_A -> Bam Submit
    UI->>API: POST /api/v1/projects/:pid/test-results/:resId/create-bug
    API->>DB: BEGIN TRANSACTION
    API->>DB: Kiem tra test_result thuoc :pid & status == 'FAIL'
    API->>DB: Atomic upsert project_counters (BUG) -> SPC-BUG-001
    API->>DB: INSERT INTO bugs (code, test_result_id, test_case_id, requirement_id, steps_to_reproduce, ...)
    API->>DB: INSERT INTO audit_logs (CREATE BUG)
    API->>DB: COMMIT TRANSACTION
    API->>SSE: emit(pid, "bug.created", { bugCode: "SPC-BUG-001", severity: "CRITICAL" })
    API-->>UI: 201 Created { bug }
```
