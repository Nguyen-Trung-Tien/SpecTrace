# Đặc tả Yêu cầu Hệ thống (PRD / SRS) — SpecTrace

**Phiên bản tài liệu:** 1.0.0  
**Trạng thái:** Approved (Single Source of Truth)  
**Tham chiếu liên kết:** [rbac-matrix.md](file:///d:/Tools/SpecTrace/docs/01-prd/rbac-matrix.md), [database-erd.md](file:///d:/Tools/SpecTrace/docs/02-architecture/database-erd.md), [api-conventions.md](file:///d:/Tools/SpecTrace/docs/02-architecture/api-conventions.md)

---

## 1. Tổng quan Yêu cầu Chức năng (Functional Requirements Summary)

| Mã FR | Tên phân hệ | Mô tả ngắn gọn | Độ ưu tiên |
| :--- | :--- | :--- | :--- |
| **FR-01** | Authentication & Session | Đăng ký, đăng nhập Argon2id, JWT Access 15m + Refresh 7d HttpOnly Cookie, Rotation & Reuse Detection | Critical |
| **FR-02** | Project, Members & Atomic Counters | Quản lý Project, phân quyền 5 vai trò theo Project, sinh mã tuần tự chống race condition | Critical |
| **FR-03** | Requirement Management & Versioning | CRUD Requirement Markdown, lưu snapshot lịch sử bất biến, so sánh Diff, Optimistic Locking | Critical |
| **FR-04** | Impact Analysis & Auto-Flagging | Tự động chuyển Test Case liên kết sang `NEEDS_REVIEW` trong cùng transaction + bắn SSE | Critical |
| **FR-05** | Test Case Management & Steps JSONB | CRUD Test Case với bước kiểm thử JSONB kéo-thả, liên kết Requirement, xác nhận rà soát | Critical |
| **FR-06** | Test Run & Step Execution | Tạo Test Run đóng băng snapshot Test Case, thực thi từng bước và chấm trạng thái kết quả | Critical |
| **FR-07** | Bug Lifecycle & 1-Click Creation | Tạo Bug 1 nút từ `FAIL` Test Result (kế thừa bước & liên kết ngược), Kanban & State Machine | Critical |
| **FR-08** | Traceability Matrix & Dashboard | Ma trận truy vết 2 chiều, biểu đồ chất lượng Recharts, bộ lọc nhanh và Export CSV | High |
| **FR-09** | Audit Log & SSE Notifications | Nhật ký kiểm toán bất biến cho mọi tác vụ ghi và stream SSE thời gian thực theo Project | High |

---

## 2. Đặc tả Chi tiết Yêu cầu Chức năng (FR-01 đến FR-09)

### FR-01: Xác thực Người dùng & Quản lý Phiên (Authentication & Session Management)

- **Mô tả:** Hệ thống cung cấp cơ chế đăng ký tài khoản, đăng nhập bằng email/mật khẩu, làm mới Access Token an toàn bằng Refresh Token Rotation lưu trong `HttpOnly Cookie`, và đăng xuất thu hồi token.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. Email phải duy nhất (so sánh không phân biệt hoa thường, chuẩn hóa lowercase và trim trước khi lưu).
  2. Mật khẩu tối thiểu 8 ký tự, tối đa 128 ký tự, bắt buộc có ít nhất 1 chữ hoa, 1 chữ thường và 1 chữ số; được băm bằng thuật toán `Argon2id` (memoryCost: 65536 KiB, timeCost: 3, parallelism: 4). Không bao giờ trả về `password_hash` trong bất kỳ API response hay log nào.
  3. Access Token ký bằng JWT (`HS256` hoặc `RS256` cấu hình qua env), thời hạn `15 phút`, chứa payload `{ sub: userId, email, tokenType: 'access' }`.
  4. Refresh Token là chuỗi ngẫu nhiên mật mã học (64 bytes hex), thời hạn `7 ngày`, chỉ lưu bản băm `SHA-256` (`token_hash`) trong bảng `refresh_tokens` kèm `family_id` và `expires_at`. Giá trị gốc chỉ gửi về client qua cookie `spectrace_refresh` với thuộc tính `HttpOnly; Secure (production); SameSite=Lax; Path=/api/v1/auth`.
  5. **Refresh Token Rotation & Reuse Detection:** Mỗi lần gọi `POST /api/v1/auth/refresh`, token cũ bị đánh dấu `revoked_at = NOW()` và tạo token mới cùng `family_id`. Nếu một token đã bị thu hồi (`revoked_at IS NOT NULL`) được gửi lại lần nữa (nghi ngờ bị đánh cắp), hệ thống lập tức thu hồi **toàn bộ** token thuộc `family_id` đó và trả về `401 AUTH_TOKEN_REUSED`.
  6. Đăng nhập sai quá 5 lần trong 15 phút từ cùng một IP hoặc cùng email sẽ bị Rate Limiter chặn (`429 COMMON_RATE_LIMITED`).
  7. **Quick Demo Login (RBAC Showcase Mode):** Khi biến môi trường `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true` (môi trường dev/demo; tắt ở production), màn hình `/login` hiển thị cụm nút **"Quick Login as Demo Admin / BA / QA / Dev"** tương ứng với các tài khoản seed (`admin@spectrace.dev`, `ba@spectrace.dev`, `qa@spectrace.dev`, `dev@spectrace.dev`) để trải nghiệm nhanh phân quyền RBAC. Khi biến này khác `true`, các nút Demo Login không được hiển thị.
- **Tiêu chí Chấp nhận (Acceptance Criteria):**
  - **AC-01.1 (Đăng ký & Đăng nhập thành công):**
    - *Given* người dùng chưa có tài khoản với email `qa@spectrace.dev`.
    - *When* gửi `POST /api/v1/auth/register` với email, họ tên và mật khẩu hợp lệ, sau đó gọi `POST /api/v1/auth/login`.
    - *Then* hệ thống trả về HTTP `200`, body chứa `accessToken` hợp lệ có `exp` = 15 phút, thiết lập cookie `spectrace_refresh` có cờ `HttpOnly`, không trả về `password_hash`, và ghi một bản ghi `LOGIN` vào `audit_logs`.
  - **AC-01.2 (Refresh Token Rotation):**
    - *Given* người dùng có `spectrace_refresh` cookie hợp lệ chưa hết hạn và chưa bị thu hồi.
    - *When* gửi `POST /api/v1/auth/refresh`.
    - *Then* token cũ được cập nhật `revoked_at` và `replaced_by_token_id` trong một database transaction, cookie mới được cấp với thời hạn 7 ngày mới, và Access Token mới được trả về.
  - **AC-01.3 (Phát hiện Tái sử dụng Refresh Token):**
    - *Given* Refresh Token T1 đã được xoay vòng sang T2.
    - *When* kẻ tấn công hoặc client gửi lại cookie chứa T1 tới `POST /api/v1/auth/refresh`.
    - *Then* hệ thống từ chối với HTTP `401` mã lỗi `AUTH_TOKEN_REUSED`, thu hồi toàn bộ các token đang hoạt động thuộc cùng `family_id` (bao gồm cả T2), và xóa cookie trên response.
  - **AC-01.4 (Quick Login ở chế độ Demo RBAC):**
    - *Given* Frontend chạy với `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true` và database đã chạy seed tài khoản mẫu.
    - *When* người dùng nhấn nút **"Quick Login as Demo QA"** trên màn hình `/login`.
    - *Then* hệ thống gọi `POST /api/v1/auth/login` với tài khoản `qa@spectrace.dev`, cấp JWT + cookie hợp lệ và điều hướng vào workspace với đúng quyền `QA`; khi `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` không phải `true`, nút Quick Login hoàn toàn bị ẩn.

---

### FR-02: Quản lý Dự án, Thành viên & Bộ đếm Mã Tự động (Projects, Members & Atomic Counters)

- **Mô tả:** Người dùng đã xác thực có thể tạo dự án mới (tự động trở thành `ADMIN` của dự án), mời thành viên hiện có theo email, thay đổi vai trò, và hệ thống tự động cấp phát mã định danh tuần tự duy nhất cho mọi thực thể con.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. Mỗi Project có `key` duy nhất trên toàn hệ thống (bỏ qua các Project đã soft-delete nếu chính sách cho phép, nhưng trong MVP khuyến nghị duy nhất toàn cục hoặc partial unique `WHERE deleted_at IS NULL`), định dạng `^[A-Z][A-Z0-9]{1,9}$` (độ dài 2–10 ký tự, ví dụ `SPC`, `PAY2`). Không cho phép sửa `key` sau khi Project đã phát sinh thực thể con để giữ tính bất biến của mã (`SPC-REQ-001`).
  2. Khi tạo Project thành công, trong cùng 1 transaction phải thêm người tạo vào `project_members` với `role = 'ADMIN'`.
  3. Một Project luôn phải có ít nhất 1 thành viên giữ vai trò `ADMIN`. Hệ thống từ chối hạ quyền hoặc xóa `ADMIN` cuối cùng (`409 PROJECT_LAST_ADMIN`).
  4. **Atomic Code Generation:** Mọi mã thực thể (`REQ`, `TC`, `TR`, `BUG`) được sinh trong cùng PostgreSQL transaction tạo thực thể bằng câu lệnh:
     `INSERT INTO project_counters (project_id, entity_type, last_value) VALUES ($1, $2, 1) ON CONFLICT (project_id, entity_type) DO UPDATE SET last_value = project_counters.last_value + 1 RETURNING last_value;`
     Kết quả được format thành `<PROJECT_KEY>-<ENTITY_TYPE>-<PAD3(last_value)>` (ví dụ `SPC-REQ-001`, đến `1000` sẽ là `SPC-REQ-1000`).
- **Tiêu chí Chấp nhận (Acceptance Criteria):**
  - **AC-02.1 (Tạo Project & Gán quyền Admin tự động):**
    - *Given* người dùng A đã đăng nhập.
    - *When* gửi `POST /api/v1/projects` với `name: "Core Billing"` và `key: "BILL"`.
    - *Then* hệ thống trả về HTTP `201`, tạo bản ghi `projects` và bản ghi `project_members` với `user_id = A, role = 'ADMIN'` trong cùng một transaction.
  - **AC-02.2 (Sinh mã tuần tự chống Race Condition):**
    - *Given* Project `SPC` hiện có counter `REQ = 0`.
    - *When* 20 request tạo Requirement được gửi đồng thời (`Promise.all`) vào Project `SPC`.
    - *Then* tất cả 20 request thành công với 20 mã phân biệt liên tiếp từ `SPC-REQ-001` đến `SPC-REQ-020`, không có bất kỳ lỗi unique constraint hay nhảy/trùng mã nào.
  - **AC-02.3 (Chặn xóa Admin cuối cùng):**
    - *Given* Project `SPC` chỉ có duy nhất User A giữ vai trò `ADMIN`.
    - *When* User A gửi request hạ quyền chính mình xuống `BA` hoặc xóa mình khỏi Project.
    - *Then* hệ thống từ chối với HTTP `409` mã lỗi `PROJECT_LAST_ADMIN` và dữ liệu `project_members` giữ nguyên.

---

### FR-03: Quản lý Requirement & Lưu trữ Phiên bản (Requirements & Immutable Versioning)

- **Mô tả:** Cho phép BA và Admin soạn thảo, cập nhật, phê duyệt, kiểm tra lịch sử phiên bản và so sánh khác biệt (Diff) giữa các phiên bản của Requirement.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. Khi tạo Requirement mới: `code` tự động sinh (`SPC-REQ-XXX`), `version = 1`, `status = 'DRAFT'` (hoặc cho phép khởi tạo `DRAFT`/`REVIEW`), đồng thời tạo ngay bản ghi đầu tiên `version_number = 1` trong `requirement_versions` trong cùng transaction.
  2. Nội dung `description` hỗ trợ Markdown. Mọi nội dung Markdown phải được sanitize (loại bỏ `<script>`, `<iframe>`, `onerror=`, `javascript:` URLs) trước khi render ở Frontend và kiểm tra an toàn ở Backend.
  3. Khi cập nhật nội dung (`title` hoặc `description` hoặc `acceptance_criteria`), client bắt buộc gửi `expectedVersion` (Optimistic Locking). Nếu `expectedVersion !== current.version`, API trả về `409 REQ_VERSION_CONFLICT` để tránh ghi đè mù.
  4. Nếu chỉ thay đổi `priority` hoặc `status` mà **không** thay đổi `title`, `description`, `acceptance_criteria`, hệ thống **không** tăng `version` và **không** gắn cờ `NEEDS_REVIEW` cho Test Case (chỉ ghi `audit_logs` `STATUS_CHANGE` hoặc `UPDATE`).
  5. Nếu `title`, `description`, hoặc `acceptance_criteria` thay đổi: tăng `version = version + 1`, chèn snapshot mới vào `requirement_versions`, và kích hoạt quy trình Impact Analysis (FR-04).
  6. Xóa Requirement sử dụng Soft Delete (`deleted_at = NOW()`). Không cho phép xóa nếu đang có Test Case liên kết hoặc yêu cầu hủy liên kết / cảnh báo rõ ràng (trong MVP: cho phép soft-delete và vô hiệu hóa hiển thị liên kết ở UI nhưng giữ nguyên dữ liệu tham chiếu cho lịch sử Test Run/Bug).
- **Tiêu chí Chấp nhận (Acceptance Criteria):**
  - **AC-03.1 (Tạo Requirement kèm Snapshot v1):**
    - *Given* User có vai trò `BA` trong Project `SPC`.
    - *When* gửi `POST /api/v1/projects/:id/requirements` với `title`, `description`, `priority: "HIGH"`.
    - *Then* hệ thống trả về HTTP `201` với `code: "SPC-REQ-001"`, `version: 1`, và bảng `requirement_versions` có 1 bản ghi `version_number = 1` khớp nội dung vừa tạo.
  - **AC-03.2 (Phát hiện xung đột phiên bản — Optimistic Locking):**
    - *Given* Requirement `SPC-REQ-001` đang ở `version = 2`. BA1 và BA2 cùng mở form chỉnh sửa lúc `version = 2`. BA1 lưu thành công trước, nâng lên `version = 3`.
    - *When* BA2 nhấn lưu với `expectedVersion: 2`.
    - *Then* API từ chối với HTTP `409` mã lỗi `REQ_VERSION_CONFLICT`, kèm `currentVersion: 3` trong `error.details`, và không ghi đè thay đổi của BA1.
  - **AC-03.3 (So sánh Diff giữa 2 phiên bản):**
    - *Given* Requirement `SPC-REQ-001` có các snapshot `v1`, `v2`, `v3` trong `requirement_versions`.
    - *When* người dùng gọi `GET /api/v1/projects/:id/requirements/:reqId/versions/compare?from=1&to=3`.
    - *Then* API trả về cả hai snapshot `v1` và `v3` cùng cấu trúc diff trường thay đổi (`title`, `description`, `acceptanceCriteria`) để UI hiển thị diff trực quan.

---

### FR-04: Phân tích Tác động Tự động (Impact Analysis & Auto-Flagging)

- **Mô tả:** Cơ chế cốt lõi đảm bảo mọi thay đổi nội dung đặc tả đều tự động lan tỏa tới các Test Case liên kết một cách nguyên tử (ACID) và thông báo tức thì cho QA.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. Khi có thay đổi nội dung Requirement (`title`, `description`, hoặc `acceptance_criteria`) làm tăng `version`, trong **cùng 1 PostgreSQL Transaction**, hệ thống phải thực hiện tuần tự:
     - Bước 1: Cập nhật bảng `requirements` (`version = version + 1`, `updated_by`, `updated_at = NOW()`).
     - Bước 2: Chèn bản ghi mới vào `requirement_versions`.
     - Bước 3: Truy vấn các `test_case_id` trong `req_testcase_links` đang liên kết với Requirement này (chỉ các Test Case có `deleted_at IS NULL` và `status NOT IN ('DEPRECATED', 'NEEDS_REVIEW')` — hoặc tất cả các Test Case `READY` / `DRAFT`). Cập nhật `test_cases.status = 'NEEDS_REVIEW'` và lưu `impacted_by_req_version` hoặc đối chiếu qua `req_testcase_links.linked_req_version < req.version`.
     - Bước 4: Ghi bản ghi `VERSION_BUMP` cho Requirement và `FLAG_NEEDS_REVIEW` (kèm danh sách `flaggedTestCaseIds` trong metadata) vào `audit_logs`.
  2. **Rollback Guarantee:** Nếu bất kỳ bước nào trong 4 bước trên thất bại, toàn bộ transaction phải rollback; không được phép tồn tại trạng thái Requirement đã tăng `version` nhưng Test Case chưa chuyển `NEEDS_REVIEW`.
  3. **Post-Commit SSE:** Sự kiện SSE `requirement.updated_impact` chỉ được phát đi **sau khi** transaction commit thành công xuống PostgreSQL. Nếu transaction rollback, tuyệt đối không bắn SSE.
  4. UI cung cấp màn hình/bộ lọc **Impact Queue** liệt kê tất cả Test Case ở trạng thái `NEEDS_REVIEW`, hiển thị rõ Requirement nào đã thay đổi và Diff giữa `linked_req_version` với `current_req_version`.
- **Tiêu chí Chấp nhận (Acceptance Criteria):**
  - **AC-04.1 (Cập nhật Requirement & Gắn cờ Test Case nguyên tử):**
    - *Given* `SPC-REQ-001` (`version = 1`) đang liên kết với 2 Test Case: `SPC-TC-001` (`READY`) và `SPC-TC-002` (`READY`), và 1 Test Case `SPC-TC-003` (`DEPRECATED`).
    - *When* BA cập nhật `description` của `SPC-REQ-001` với `expectedVersion: 1`.
    - *Then* `SPC-REQ-001` lên `version = 2`, `requirement_versions` thêm bản ghi `v2`, `SPC-TC-001` và `SPC-TC-002` chuyển sang `NEEDS_REVIEW`, `SPC-TC-003` giữ nguyên `DEPRECATED`, `audit_logs` ghi nhận đầy đủ, và SSE event được phát tới các client đang mở Project đó.
  - **AC-04.2 (Đảm bảo Rollback khi lỗi xảy ra giữa chừng):**
    - *Given* Requirement `SPC-REQ-001` đang ở `version = 1` và liên kết với `SPC-TC-001` (`READY`).
    - *When* xảy ra lỗi database ở bước ghi `audit_logs` trong transaction cập nhật Requirement.
    - *Then* toàn bộ transaction bị rollback: `SPC-REQ-001` vẫn ở `version = 1`, không có bản ghi `v2`, `SPC-TC-001` vẫn ở `READY`, và không có sự kiện SSE nào được phát ra.
  - **AC-04.3 (Thay đổi Metadata không gây nhiễu Review):**
    - *Given* `SPC-REQ-001` (`version = 2`, `priority = MEDIUM`) liên kết với `SPC-TC-001` (`READY`).
    - *When* BA chỉ thay đổi `priority` thành `HIGH` (nội dung giữ nguyên).
    - *Then* `SPC-REQ-001` vẫn giữ `version = 2`, không tạo snapshot mới, và `SPC-TC-001` vẫn giữ trạng thái `READY`.

---

### FR-05: Quản lý Test Case, Bước Kiểm thử JSONB & Liên kết (Test Cases & Review Acknowledgement)

- **Mô tả:** Cho phép QA tạo và quản lý Test Case với danh sách bước kiểm thử có thứ tự (lưu dưới dạng JSONB), liên kết với nhiều Requirement, và xác nhận hoàn tất rà soát sau khi Requirement thay đổi.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. Mỗi Test Case có mã tự động `SPC-TC-XXX`, `title`, `preconditions` (tùy chọn), `priority`, `status` (`DRAFT`, `READY`, `NEEDS_REVIEW`, `DEPRECATED`), và mảng `steps` JSONB tối thiểu 1 bước: `Array<{ id: UUID, order: number, action: string, expectedResult: string }>`.
  2. Thứ tự `order` trong `steps` phải là dãy liên tiếp bắt đầu từ `1` (`1, 2, ..., N`). Backend tự chuẩn hóa lại `order` theo chỉ mục mảng sau khi validate bằng Zod khi người dùng kéo-thả trên Frontend (`@dnd-kit/core`).
  3. **Liên kết Requirement ↔ Test Case:** Cả Requirement và Test Case bắt buộc phải thuộc cùng một `project_id` và đều chưa bị soft-delete (`deleted_at IS NULL`). Nếu liên kết đã tồn tại, trả về `409 TC_ALREADY_LINKED`. Khi liên kết, ghi `linked_req_version = requirement.version` hiện tại.
  4. **Acknowledge Review:** Khi Test Case ở trạng thái `NEEDS_REVIEW`, QA có thể rà soát xong (có hoặc không kèm chỉnh sửa các bước) và bấm nút **"Mark as Reviewed (Ready)"**. Hệ thống cập nhật `test_cases.status = 'READY'`, đồng bộ toàn bộ `req_testcase_links.linked_req_version` của Test Case đó lên `requirement.version` hiện hành trong cùng 1 transaction, và ghi `audit_logs`.
- **Tiêu chí Chấp nhận (Acceptance Criteria):**
  - **AC-05.1 (Tạo & Kéo-thả sắp xếp bước kiểm thử):**
    - *Given* User có vai trò `QA` trong Project `SPC`.
    - *When* tạo Test Case với 3 bước và sau đó kéo bước 3 lên vị trí số 1 rồi lưu.
    - *Then* API lưu mảng `steps` với thứ tự `order: 1, 2, 3` chính xác theo thứ tự mới, bảo toàn `id` của từng bước.
  - **AC-05.2 (Chặn liên kết chéo Project — Anti-IDOR):**
    - *Given* Requirement `R1` thuộc Project A và Test Case `TC1` thuộc Project B.
    - *When* người dùng gọi API liên kết `TC1` vào `R1` dưới ngữ cảnh Project A.
    - *Then* Backend từ chối với HTTP `404` hoặc `403` (`TC_NOT_FOUND` hoặc `PROJECT_CROSS_TENANT_FORBIDDEN`), không tạo bản ghi trong `req_testcase_links`.
  - **AC-05.3 (Xác nhận Review sau khi Requirement đổi version):**
    - *Given* `SPC-TC-001` đang ở `NEEDS_REVIEW` với `linked_req_version = 1` trong khi `SPC-REQ-001` đang ở `version = 2`.
    - *When* QA cập nhật bước kiểm thử và gọi `POST /api/v1/projects/:id/test-cases/:tcId/acknowledge-review`.
    - *Then* `SPC-TC-001.status` chuyển thành `READY`, `req_testcase_links.linked_req_version` cập nhật thành `2`, và ghi nhận `audit_logs`.

---

### FR-06: Quản lý & Thực thi Test Run (Test Runs & Snapshot Execution)

- **Mô tả:** Cho phép QA lập kế hoạch Test Run, chọn các Test Case cần chạy, đóng băng nội dung các bước kiểm thử tại thời điểm tạo Run, và thực thi chấm kết quả từng bước.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. Khi tạo Test Run (`POST /api/v1/projects/:id/test-runs`) với danh sách `testCaseIds`:
     - Chỉ cho phép đưa vào các Test Case thuộc cùng Project, chưa bị soft-delete và không ở trạng thái `DEPRECATED`.
     - Trong cùng transaction: sinh mã `SPC-TR-XXX`, tạo bản ghi `test_runs` (`status = 'PLANNED'`), và với mỗi `testCaseId` tạo một bản ghi `test_results` với `status = 'UNTESTED'`, đồng thời chụp toàn bộ `{ code, title, preconditions, steps }` của Test Case tại thời điểm đó vào `test_case_snapshot` (JSONB).
  2. Nếu Test Case gốc bị sửa đổi hoặc xóa mềm sau khi Test Run đã tạo, `test_case_snapshot` trong `test_results` **vẫn giữ nguyên** để đảm bảo bằng chứng kiểm thử lịch sử chính xác.
  3. Khi QA bắt đầu thực thi bất kỳ Test Result nào, nếu Test Run đang ở `PLANNED`, hệ thống tự động chuyển Test Run sang `IN_PROGRESS` (`started_at = NOW()`).
  4. QA ghi nhận kết quả từng bước (`step_results` JSONB: `Array<{ stepId: string, status: 'PASS'|'FAIL'|'BLOCKED'|'SKIPPED', actualResult?: string }>`) và trạng thái tổng của `test_result` (`PASS`, `FAIL`, `BLOCKED`, `SKIPPED`, `UNTESTED`), kèm `environment`, `actual_notes`, `executed_by`, `executed_at = NOW()`, và đóng băng mảng các bước kiểm thử tại thời điểm chấm kết quả vào `steps_snapshot` (`JSONB`).
  5. Khi Test Run kết thúc (`COMPLETED` hoặc `ABORTED`), gán `completed_at = NOW()`. Không cho phép cập nhật kết quả khi Test Run đã `COMPLETED` hoặc `ABORTED` (trừ khi Admin/QA mở lại hoặc tạo Test Run mới; trong MVP khóa sửa đổi ở trạng thái `COMPLETED`/`ABORTED` và trả về `409 TR_ALREADY_CLOSED`).
- **Tiêu chí Chấp nhận (Acceptance Criteria):**
  - **AC-06.1 (Đóng băng Snapshot khi tạo Test Run):**
    - *Given* `SPC-TC-001` có 2 bước kiểm thử. QA tạo Test Run `SPC-TR-001` chứa `SPC-TC-001`. Sau đó QA sửa `SPC-TC-001` thành 4 bước.
    - *When* QA mở màn hình thực thi `SPC-TR-001`.
    - *Then* Test Result của `SPC-TC-001` trong `SPC-TR-001` vẫn hiển thị đúng 2 bước từ `test_case_snapshot` tại thời điểm tạo Run.
  - **AC-06.2 (Chấm kết quả Test Result & Tự động chuyển trạng thái Run):**
    - *Given* `SPC-TR-001` đang ở trạng thái `PLANNED` và có 2 Test Result ở trạng thái `UNTESTED`.
    - *When* QA cập nhật Test Result thứ nhất sang `FAIL` kèm `stepResults` chỉ định bước 2 thất bại và `actualNotes: "HTTP 500 on checkout"`.
    - *Then* `SPC-TR-001` tự động chuyển sang `IN_PROGRESS` (`started_at` được gán), Test Result lưu `status = 'FAIL'`, `executed_by`, `executed_at`, `steps_snapshot` đóng băng đúng các bước tại thời điểm chấm, và `audit_logs` ghi nhận.
  - **AC-06.3 (Khóa chỉnh sửa khi Test Run đã hoàn tất):**
    - *Given* `SPC-TR-001` đã được đóng với trạng thái `COMPLETED`.
    - *When* QA gửi request cập nhật trạng thái một Test Result thuộc `SPC-TR-001`.
    - *Then* API từ chối với HTTP `409` mã lỗi `TR_ALREADY_CLOSED`.

---

### FR-07: Quản lý Bug & Tạo Bug 1-Click từ Test Result (Bug Tracking & 1-Click Creation)

- **Mô tả:** Cho phép tạo Bug thủ công hoặc tự động kế thừa ngữ cảnh chỉ với 1 nút bấm từ `Test Result = FAIL`, theo dõi vòng đời Bug qua State Machine phân quyền và giao diện Kanban/Table.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. **1-Click Bug Creation từ Test Result (`POST /api/v1/projects/:id/test-results/:resultId/create-bug`):**
     - Chỉ áp dụng cho Test Result có `status = 'FAIL'` (nếu khác `FAIL`, trả về `422 BUG_SOURCE_NOT_FAILED`).
     - Tự động kế thừa dữ liệu từ `test_results` + `test_case_snapshot`:
       - `title` mặc định: `[<TC_CODE>] <TC_TITLE> - Step <FAILED_STEP_ORDER> Failed` (cho phép QA sửa lại trước khi submit trên Slide-over Drawer hoặc dùng trực tiếp nếu gọi API).
       - `steps_to_reproduce`: định dạng Markdown từ `preconditions` + danh sách các bước từ `test_case_snapshot.steps` tới bước lỗi + `actual_notes`.
       - `expected_result`: lấy từ `expectedResult` của bước lỗi (hoặc tổng hợp).
       - `actual_result`: lấy từ `actualResult` của bước lỗi / `actual_notes`.
       - `environment`: kế thừa từ `test_results.environment`.
       - Gán tự động khóa ngoại `test_result_id = result.id`, `test_case_id = result.test_case_id`, và `requirement_id` (lấy tự động nếu Test Case liên kết đúng 1 Requirement, hoặc cho phép chọn từ danh sách Requirement liên kết).
  2. Một Test Result bị `FAIL` có thể liên kết nhiều Bug (hoặc hiển thị danh sách Bug đã tạo từ kết quả đó để tránh tạo trùng lặp vô ý).
  3. **Bug State Machine & RBAC Transition:**
     - `OPEN` → `IN_PROGRESS` (DEV, ADMIN) hoặc `WONT_FIX` (DEV, QA, ADMIN)
     - `IN_PROGRESS` → `FIXED` (DEV, ADMIN) hoặc `OPEN` (DEV, ADMIN) hoặc `WONT_FIX` (DEV, ADMIN)
     - `FIXED` → `VERIFIED` (QA, ADMIN) hoặc `REOPENED` (QA, ADMIN)
     - `VERIFIED` → `CLOSED` (QA, ADMIN) hoặc `REOPENED` (QA, ADMIN)
     - `REOPENED` → `IN_PROGRESS` (DEV, ADMIN) hoặc `WONT_FIX` (DEV, QA, ADMIN)
     - `WONT_FIX` → `CLOSED` (QA, ADMIN) hoặc `REOPENED` (QA, BA, ADMIN)
     - `CLOSED` → `REOPENED` (QA, BA, ADMIN)
     Chuyển trạng thái không hợp lệ trả về `422 BUG_INVALID_TRANSITION`; sai vai trò trả về `403 PROJECT_FORBIDDEN_ROLE`.
  4. **Kanban Board (`@dnd-kit/core`):** Hiển thị Bug theo các cột trạng thái; kéo-thả thẻ Bug gọi API chuyển trạng thái với Optimistic UI và rollback tức thì kèm toast lỗi nếu vi phạm state machine hoặc RBAC.
- **Tiêu chí Chấp nhận (Acceptance Criteria):**
  - **AC-07.1 (Tạo Bug 1-Click từ Test Result FAIL):**
    - *Given* Test Result `TR-RES-1` thuộc `SPC-TR-001` có `status = 'FAIL'`, `test_case_snapshot` là `SPC-TC-005` liên kết với `SPC-REQ-002`.
    - *When* QA nhấn nút "Create Bug" trên kết quả `FAIL` đó và xác nhận tạo.
    - *Then* hệ thống sinh mã `SPC-BUG-001`, tạo bản ghi `bugs` với `status = 'OPEN'`, `test_result_id = TR-RES-1.id`, `test_case_id = SPC-TC-005.id`, `requirement_id = SPC-REQ-002.id`, `steps_to_reproduce` chứa đầy đủ các bước từ snapshot, và phát SSE `bug.created`.
  - **AC-07.2 (Chặn tạo Bug tự động từ kết quả PASS):**
    - *Given* Test Result `TR-RES-2` có `status = 'PASS'`.
    - *When* gọi `POST /api/v1/projects/:id/test-results/:resultId/create-bug`.
    - *Then* API trả về HTTP `422` mã lỗi `BUG_SOURCE_NOT_FAILED`.
  - **AC-07.3 (Thực thi State Machine & Phân quyền chuyển trạng thái Bug):**
    - *Given* `SPC-BUG-001` đang ở trạng thái `FIXED`.
    - *When* User có vai trò `DEV` cố tình gọi API chuyển `SPC-BUG-001` sang `VERIFIED` hoặc `CLOSED`.
    - *Then* API từ chối với HTTP `403` mã lỗi `PROJECT_FORBIDDEN_ROLE` vì chỉ `QA` hoặc `ADMIN` mới được xác minh sửa lỗi.

---

### FR-08: Ma trận Truy vết (Traceability Matrix) & Dashboard Chất lượng

- **Mô tả:** Cung cấp cái nhìn toàn cảnh về mức độ phủ kiểm thử và sức khỏe dự án thông qua ma trận truy vết 2 chiều, bộ lọc trạng thái rủi ro, biểu đồ trực quan và xuất CSV.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. **Traceability Matrix (RTM):**
     - Mỗi hàng là một `Requirement` (chưa soft-delete), hiển thị: Mã (`code`), Tiêu đề (`title`), Trạng thái (`status`), Phiên bản hiện hành (`version`), Độ ưu tiên (`priority`).
     - Cột Test Cases liệt kê các Test Case liên kết kèm trạng thái (`READY`, `NEEDS_REVIEW`, `DRAFT`) và cờ cảnh báo **Version Drift** nếu `linked_req_version < requirement.version`.
     - Cột Latest Execution hiển thị kết quả gần nhất (`PASS`/`FAIL`/`BLOCKED`/`UNTESTED`) của từng Test Case liên kết.
     - Cột Active Bugs liệt kê số lượng và mã các Bug chưa đóng (`OPEN`, `IN_PROGRESS`, `REOPENED`, `FIXED`) gắn với Requirement hoặc Test Case/Test Result thuộc nhánh đó.
     - Hỗ trợ bộ lọc nhanh: *Uncovered Requirements* (0 Test Case liên kết), *Impacted / Stale* (có Test Case `NEEDS_REVIEW`), *Failing / Has Open Bugs*.
  2. **Dashboard Metrics (Recharts):**
     - KPI Cards: Tổng số Requirement & % Coverage (số REQ có ít nhất 1 TC `READY` hoặc đang liên kết / tổng REQ `APPROVED`+`REVIEW`), số Test Case `NEEDS_REVIEW`, Pass Rate của Test Run gần nhất, tổng Open Bugs (nhấn mạnh `BLOCKER` + `CRITICAL`).
     - Biểu đồ: Test Execution Trend / Status Breakdown, Bug by Severity, Requirement Coverage by Priority.
  3. **Export CSV:** Xuất toàn bộ bảng RTM (áp dụng đúng bộ lọc hiện hành) ra file `.csv` UTF-8 có BOM để mở chuẩn trên Excel, tránh lỗi công thức CSV Injection (escape các ký tự đầu dòng `=`, `+`, `-`, `@`).
- **Tiêu chí Chấp nhận (Acceptance Criteria):**
  - **AC-08.1 (Hiển thị chính xác Coverage & Lệch phiên bản trên RTM):**
    - *Given* Project `SPC` có `REQ-1` (0 TC), `REQ-2` (v2, liên kết `TC-1` trạng thái `NEEDS_REVIEW` ở `linked_req_version=1`), và `REQ-3` (v1, liên kết `TC-2` `READY`, lần chạy gần nhất `FAIL` sinh ra `BUG-1` `OPEN`).
    - *When* User mở `/projects/:id/traceability`.
    - *Then* RTM hiển thị `REQ-1` có cảnh báo "Uncovered", `REQ-2` gắn badge cảnh báo lệch phiên bản (`v1 → v2`), và `REQ-3` hiển thị `FAIL` kèm pill `SPC-BUG-001 (OPEN)`.
  - **AC-08.2 (Export CSV an toàn chống CSV Injection):**
    - *Given* một Requirement có tiêu đề bắt đầu bằng `=CMD|'/C calc'!A0`.
    - *When* User nhấn "Export CSV" trên RTM.
    - *Then* file CSV xuất ra tự động thêm tiền tố escape (ví dụ `'=CMD...`) trong ô đó và giữ nguyên cấu trúc các cột chính xác.

---

### FR-09: Nhật ký Kiểm toán (Audit Log), Thông báo Bền vững (Notifications) & SSE

- **Mô tả:** Ghi nhận bất biến mọi sự kiện quan trọng trong hệ thống, lưu trữ lịch sử thông báo bền vững vào bảng `notifications` và đẩy thông báo thời gian thực tới các thành viên đang mở cùng Project qua Server-Sent Events (SSE).
- **Quy tắc nghiệp vụ (Business Rules):**
  1. **Audit Log:** Bảng `audit_logs` chỉ cho phép `INSERT` ở tầng ứng dụng (không cung cấp endpoint `PUT`/`PATCH`/`DELETE`). Mỗi bản ghi lưu: `project_id` (nullable với sự kiện cấp user như `LOGIN`), `actor_id` (`ON DELETE SET NULL` để giữ lịch sử khi xóa user), `entity_type`, `entity_id`, `entity_code`, `action`, `diff_json` (JSONB chứa `before`/`after` hoặc metadata tác động), `ip_address`, `user_agent`, `created_at` (UTC `TIMESTAMPTZ`).
  2. **SSE Stream (`GET /api/v1/projects/:projectId/events`):**
     - Yêu cầu xác thực hợp lệ và quyền thành viên Project (`VIEWER` trở lên). Vì trình duyệt `EventSource` chuẩn không gửi được header `Authorization`, sử dụng `@microsoft/fetch-event-source` (hoặc `fetch` stream) ở Frontend để truyền `Authorization: Bearer <accessToken>` sạch sẽ, không đưa JWT lên URL query string.
     - Các loại sự kiện phát hành: `requirement.updated_impact`, `testcase.reviewed`, `testrun.updated`, `bug.created`, `bug.status_changed`, `member.updated`.
     - Server gửi comment heartbeat `: keep-alive\n\n` mỗi 25 giây để giữ kết nối qua Nginx/Load Balancer.
     - Khi client ngắt kết nối (`req.raw.on('close')`), server lập tức hủy subscription, clear timer heartbeat và giảm bộ đếm kết nối của user.
  3. **Persistent Notifications & Trạng thái Đã đọc (`notifications`):**
     - **Ghi DB trước → Bắn SSE sau:** Mọi sự kiện cần thông báo cho người dùng phải được ghi vào bảng `notifications` (`user_id`, `project_id`, `type`, `title`, `metadata`, `link`, `is_read = false`) trước khi phát SSE sau khi transaction commit, đảm bảo người dùng offline không bị mất thông báo khi đăng nhập lại.
     - **Đa ngôn ngữ hóa Thông báo (i18n):** Cột `title` giữ vai trò bản tóm tắt tiếng Anh mặc định (fallback), còn cột `metadata` (`JSONB`, nullable) lưu các tham số động (VD: `{ "code": "SPC-REQ-001", "version": 2, "impactedCount": 3 }`). Cả API `GET /api/notifications` lẫn payload SSE đều trả về `type` + `metadata` để Frontend render thông báo theo ngôn ngữ hiện tại (`notifications.<type>`).
     - Người dùng có thể xem danh sách thông báo kèm số lượng chưa đọc (`unreadCount`), đánh dấu đã đọc từng thông báo (`PATCH /api/notifications/:id/read`) hoặc đánh dấu tất cả đã đọc (`PATCH /api/notifications/read-all`).
- **Tiêu chí Chấp nhận (Acceptance Criteria):**
  - **AC-09.1 (Nhận thông báo Impact Realtime qua SSE):**
    - *Given* QA đang mở trang Test Cases của Project `SPC` với kết nối SSE đang hoạt động.
    - *When* BA cập nhật nội dung `SPC-REQ-001` làm 3 Test Case chuyển sang `NEEDS_REVIEW`.
    - *Then* trong vòng < 2 giây sau khi API trả về `200`, trình duyệt của QA nhận event `requirement.updated_impact` kèm `metadata` (`{ "code": "SPC-REQ-001", "version": 2, "impactedCount": 3 }`), hiển thị Toast thông báo đã dịch theo locale hiện tại (VD `en`: *"SPC-REQ-001 updated to v2 — 3 test cases need review"* hoặc `vi` tương ứng) và TanStack Query tự động invalidate query danh sách Test Case + RTM.
  - **AC-09.2 (Dọn dẹp kết nối SSE khi ngắt):**
    - *Given* có 5 client đang kết nối SSE vào Project `SPC`.
    - *When* 3 client đóng tab trình duyệt.
    - *Then* bộ đếm subscriber của Project `SPC` trên server giảm ngay lập tức xuống còn 2, toàn bộ `setInterval` heartbeat của 3 kết nối đã đóng được `clearInterval`, không phát sinh lỗi ghi stream trên socket đã đóng.
  - **AC-09.3 (Lưu lịch sử thông báo cho User Offline & Đánh dấu Đã đọc):**
    - *Given* QA đang offline khi BA cập nhật `SPC-REQ-001` làm phát sinh Impact `NEEDS_REVIEW`.
    - *When* QA đăng nhập lại và mở chuông thông báo (`GET /api/notifications`), sau đó bấm đánh dấu đã đọc (`PATCH /api/notifications/:id/read`).
    - *Then* thông báo vẫn hiển thị đầy đủ trong danh sách với `is_read = false` (kèm `unreadCount`), và sau khi đánh dấu đã đọc thì `is_read` chuyển thành `true` và `unreadCount` giảm đi 1.

---

## 3. Yêu cầu Phi chức năng (Non-Functional Requirements)

### NFR-01: Hiệu năng (Performance)
- **API Latency:** P95 < `200ms` cho các endpoint CRUD đơn thực thể; P95 < `400ms` cho endpoint Traceability Matrix và Dashboard Aggregates với quy mô dữ liệu chuẩn (500 Requirements, 1.000 Test Cases, 2.000 Links, 5.000 Test Results, 1.000 Bugs trong 1 Project).
- **Database Queries:** Không tồn tại mẫu N+1 query trong bất kỳ endpoint danh sách hoặc RTM nào; mọi truy vấn theo `project_id` và `deleted_at IS NULL` phải sử dụng Composite/Partial Index.
- **Frontend Bundle & Rendering:** First Contentful Paint (FCP) < `1.5s`; chuyển trang trong App Shell < `150ms` nhờ TanStack Query cache; bảng dữ liệu hỗ trợ phân trang server-side (`limit <= 100`).

### NFR-02: Bảo mật (Security)
- **Mật khẩu & Token:** `Argon2id` cho mật khẩu; `SHA-256` cho Refresh Token lưu DB; không lưu Access Token vào `localStorage` nếu tránh được — khuyến nghị giữ Access Token trong memory (Zustand/closure) kết hợp Refresh Token `HttpOnly` cookie để chống XSS đánh cắp token dài hạn.
- **Anti-IDOR:** 100% route cấp Project kiểm tra `ProjectRoleGuard` kết hợp ràng buộc `WHERE project_id = :projectId` tại tầng Repository.
- **XSS & Injection:** Sanitize nội dung Markdown bằng thư viện allowlist nghiêm ngặt (như `rehype-sanitize` trên FE và validator/sanitizer trên BE); sử dụng Parameterized Queries của Drizzle ORM 100% để miễn nhiễm SQL Injection.
- **HTTP Security & Rate Limiting:** Thiết lập Helmet security headers, strict CORS whitelist (`CORS_ORIGINS`), và `@nestjs/throttler` (mặc định 100 req/phút/IP; riêng `/auth/login`, `/auth/register`, `/auth/refresh` giới hạn 10 req/phút/IP).

### NFR-03: Toàn vẹn Dữ liệu & Đồng thời (ACID & Concurrency)
- Mọi thao tác ghi từ 2 bảng trở lên (tạo Project + Admin member; cập nhật Requirement + Snapshot + Flag TCs + Audit Log; tạo Test Run + Snapshot Test Results; tạo Bug 1-Click + Audit Log) **bắt buộc** bọc trong `db.transaction()`.
- Sinh mã thực thể tuần tự dùng Atomic Upsert (`ON CONFLICT DO UPDATE`) trên `project_counters`.
- Cập nhật Requirement dùng Optimistic Locking (`expectedVersion`).
- Toàn bộ mốc thời gian lưu trữ bằng PostgreSQL `TIMESTAMPTZ` theo múi giờ **UTC**.

### NFR-04: Khả năng Bảo trì & Mở rộng (Maintainability & Scalability)
- Monorepo chia tách rõ ràng hợp đồng dữ liệu tại `packages/shared` (Zod schemas làm nguồn chân lý duy nhất cho validation BE & FE).
- Kiến trúc Backend 3 lớp tách biệt (Controller → Service → Repository), cho phép thay thế hoặc mở rộng SSE Event Bus sang Redis Pub/Sub ở Phase 2 mà không phải sửa Service nghiệp vụ.

### NFR-05: Khả năng Tiếp cận & Trải nghiệm (Accessibility & Usability)
- Tuân thủ WCAG 2.1 Level AA về độ tương phản màu sắc ở cả Dark Mode và Light Mode.
- Hỗ trợ điều hướng bàn phím đầy đủ: `Ctrl+K` / `Cmd+K` mở Command Palette, `Esc` đóng Slide-over Drawer/Modal, focus ring rõ ràng (`2px solid var(--accent)`).

### NFR-06: Khả năng Quan sát & Healthcheck (Observability & Healthcheck)
- Toàn bộ request API gắn `X-Request-Id` (UUID) và log ra stdout dạng JSON có cấu trúc qua `nestjs-pino`.
- Tự động che giấu (redact) các trường nhạy cảm (`password`, `passwordHash`, `authorization`, `cookie`, `refreshToken`, `accessToken`) trong mọi bản ghi log.
- **Health Check (`GET /api/health`):** Backend cung cấp endpoint công khai `GET /api/health` kiểm tra trạng thái ứng dụng và kết nối PostgreSQL (`SELECT 1`), trả về `200 OK` (khi DB sẵn sàng) hoặc `503 Service Unavailable` (khi mất kết nối DB). Endpoint này được dùng làm `healthcheck` trong `docker/docker-compose.yml` để đảm bảo `frontend` chỉ khởi chạy khi `backend` đã sẵn sàng.

### NFR-07: Đa ngôn ngữ (Internationalization — i18n `en` ↔ `vi`)
- **Cơ chế & Routing:** Frontend hỗ trợ chuyển đổi mượt mà giữa tiếng Anh (`en`, mặc định) và tiếng Việt (`vi`) bằng thư viện `next-intl` đọc từ cookie `NEXT_LOCALE`. Tuyệt đối **không** thêm URL prefix `/en/` hay `/vi/` vào đường dẫn để giữ sạch cấu trúc routing và URL `searchParams`.
- **Phạm vi áp dụng:** Chỉ áp dụng i18n cho giao diện người dùng (UI chrome, nhãn điều hướng, nút bấm, badge trạng thái, thông báo hệ thống/SSE, bảng mã lỗi `errors.<CODE>` và thông điệp validation form). **Không** đa ngôn ngữ hóa nội dung nghiệp vụ do người dùng nhập (`title`, `description`, `steps`, `actual_notes`).
- **Định dạng Dữ liệu theo Locale:** Mọi mốc thời gian `TIMESTAMPTZ` (UTC) trả về từ API phải được định dạng hiển thị trên Frontend theo locale hiện tại (`en` hoặc `vi`) và múi giờ trình duyệt của người dùng.
- **Ranh giới Backend / Frontend:** Backend **không** dịch thông báo lỗi; API chỉ trả về `error.code` chuẩn từ `@spectrace/shared` (kèm `message` tiếng Anh cho log), Frontend chịu trách nhiệm ánh xạ `error.code` sang thông báo tương ứng trong `frontend/messages/{locale}.json`.
