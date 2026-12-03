# Tầm nhìn & Phạm vi Sản phẩm (Vision & Scope) — SpecTrace

**Phiên bản tài liệu:** 1.0.0  
**Trạng thái:** Approved (Single Source of Truth)  
**Đối tượng đọc:** Product Owner, Business Analyst, QA Lead, Tech Lead, Frontend/Backend Engineers, AI Coding Agents  

---

## 1. Tóm tắt Điều hành (Executive Summary)

**SpecTrace** là nền tảng B2B SaaS quản lý vòng đời đặc tả yêu cầu và kiểm thử theo mô hình **truy vết khép kín (End-to-End Closed-Loop Traceability)**:

`Requirement → Test Case → Test Run (Execution) → Bug Tracking → Verification`

Khác với các công cụ quản lý issue rời rạc (nơi tài liệu đặc tả nằm ở wiki, test case nằm ở bảng tính, còn bug nằm ở tracker riêng), SpecTrace gắn kết chặt chẽ từng thực thể thông qua **Traceability Matrix (Ma trận truy vết)** và cơ chế **Impact Analysis (Phân tích tác động tự động)** chạy trên PostgreSQL ACID Transaction. Khi một Requirement thay đổi phiên bản, hệ thống tự động đóng băng bản chụp lịch sử (`requirement_versions`), đánh dấu toàn bộ các Test Case liên kết sang trạng thái `NEEDS_REVIEW`, ghi nhận nhật ký kiểm toán bất biến (`audit_logs`) và phát cảnh báo thời gian thực (SSE) đến đội ngũ QA.

---

## 2. Bối cảnh & Vấn đề Cần Giải quyết (Problem Statement)

Trong quy trình phát triển phần mềm B2B truyền thống, các đội ngũ kỹ thuật thường đối mặt với 4 điểm nghẽn nghiêm trọng:

1. **Requirement Drift (Trôi dạt đặc tả):** Business Analyst (BA) cập nhật logic nghiệp vụ trong tài liệu, nhưng QA vẫn thực thi bộ Test Case cũ vì không nhận được tín hiệu cảnh báo rõ ràng theo từng liên kết cụ thể. Kết quả là bug lọt ra production dù test report ghi nhận "100% Pass".
2. **Đứt gãy chuỗi truy vết (Broken Traceability):** Không thể trả lời nhanh các câu hỏi kiểm toán chất lượng như: *"Requirement X đã có bao nhiêu Test Case phủ?"*, *"Lần chạy Test Run Y dùng phiên bản Test Case nào?"*, hay *"Bug Z phát sinh từ bước kiểm thử nào của Requirement nào?"*.
3. **Thao tác lặp lại khi báo Bug (Manual Bug Reporting Overhead):** Khi một Test Result thất bại (`FAIL`), QA phải sao chép thủ công từng bước tái hiện (Steps to Reproduce), kết quả mong đợi, kết quả thực tế và môi trường từ Test Run sang form tạo Bug, dễ gây sai sót và thiếu ngữ cảnh cho Developer.
4. **Tranh chấp mã định danh & Thiếu nhất quán dữ liệu (Race Conditions & Inconsistent IDs):** Các hệ thống tự chế thường gặp lỗi trùng lặp mã thực thể (ví dụ `SPC-REQ-001`) khi nhiều người dùng tạo đồng thời hoặc cập nhật nửa chừng khi mất kết nối giữa nhiều bảng.

---

## 3. Mục tiêu Sản phẩm (Product Goals)

| Mã mục tiêu | Mục tiêu | Cách SpecTrace hiện thực hóa |
| :--- | :--- | :--- |
| **G-01** | **Truy vết hai chiều 100%** | Liên kết tường minh `Requirement ↔ Test Case ↔ Test Run (Snapshot) ↔ Test Result ↔ Bug`, trực quan hóa qua Requirement Traceability Matrix (RTM). |
| **G-02** | **Phát hiện tác động tức thì** | Cơ chế Atomic Impact Analysis: cập nhật Requirement tự động bump `version`, lưu snapshot bất biến, gắn cờ `NEEDS_REVIEW` cho Test Case liên kết và gửi thông báo SSE. |
| **G-03** | **Tăng tốc quy trình QA → Dev** | Tạo Bug bằng 1 cú nhấp chuột từ `Test Result = FAIL`, kế thừa tự động các bước tái hiện, kết quả mong đợi/thực tế và liên kết ngược `test_result_id` + `requirement_id`. |
| **G-04** | **Toàn vẹn dữ liệu cấp Enterprise** | Sinh mã tuần tự không trùng lặp bằng bảng `project_counters` atomic upsert; mọi ghi đa bảng chạy trong PostgreSQL Transaction; nhật ký `audit_logs` bất biến. |
| **G-05** | **Trải nghiệm tốc độ cao** | Giao diện Modern Technical Minimalism (Linear/Vercel style), điều hướng bàn phím (`Ctrl+K`), Slide-over Drawer giữ nguyên ngữ cảnh bảng, cập nhật UI tức thì. |

---

## 4. Đối tượng Sử dụng (Target Personas)

Mỗi người dùng trong SpecTrace được gán một vai trò cụ thể theo **từng Project** (Project-scoped RBAC), nghĩa là cùng một tài khoản có thể là `BA` ở Dự án A nhưng là `VIEWER` ở Dự án B.

```mermaid
flowchart LR
    ADMIN["Project Admin (Quan tri du an)"] -->|"Cau hinh du an va phan quyen"| CORE["SpecTrace Core"]
    BA["Business Analyst (BA)"] -->|"Viet & cap nhat Requirement, Version"| CORE
    QA["QA Engineer / QC"] -->|"Thiet ke Test Case, chay Test Run, Verify Bug"| CORE
    DEV["Developer (DEV)"] -->|"Sua Bug, chuyen trang thai FIXED"| CORE
    VIEWER["Stakeholder / PM (VIEWER)"] -->|"Xem Dashboard, RTM, Export bao cao"| CORE
```

### Bảng chi tiết Personas

| Persona | Vai trò hệ thống | Công việc chính (Jobs-to-be-Done) | Nỗi đau hiện tại được giải quyết |
| :--- | :--- | :--- | :--- |
| **Project Admin** | `ADMIN` | Khởi tạo dự án, cấu hình mã tiền tố (`SPC`), mời thành viên, phân quyền 5 vai trò, giám sát Audit Log. | Mất kiểm soát quyền truy cập giữa các dự án và thiếu lịch sử ai đã thay đổi gì. |
| **Business Analyst** | `BA` | Soạn thảo Requirement bằng Markdown, quản lý trạng thái (`DRAFT` → `REVIEW` → `APPROVED`), cập nhật phiên bản và theo dõi độ phủ kiểm thử. | Không biết liệu QA đã cập nhật Test Case theo thay đổi đặc tả mới nhất hay chưa. |
| **QA Engineer** | `QA` | Thiết kế Test Case dạng bước (Steps JSONB), liên kết với Requirement, rà soát Test Case bị gắn cờ `NEEDS_REVIEW`, thực thi Test Run, tạo Bug từ bước `FAIL`, xác minh lại (`VERIFIED`). | Tốn thời gian đối chiếu thay đổi đặc tả bằng tay và mất công nhập lại bước tái hiện khi log Bug. |
| **Developer** | `DEV` | Theo dõi bảng Bug (Kanban / Table), xem chính xác bước thất bại và Requirement gốc từ Test Result liên kết, sửa lỗi và chuyển trạng thái `FIXED`. | Nhận bug thiếu bước tái hiện, không rõ hành vi mong đợi theo đặc tả hiện hành. |
| **Stakeholder / PM** | `VIEWER` | Xem biểu đồ sức khỏe dự án (Dashboard), kiểm tra Traceability Matrix trước khi Go-Live, xuất báo cáo CSV. | Phải tổng hợp báo cáo chất lượng thủ công từ nhiều file Excel rời rạc trước mỗi đợt release. |

---

## 5. Phạm vi Sản phẩm (Product Scope)

### 5.1. Trong phạm vi MVP (In-Scope — Release v1.0)

1. **Xác thực & Quản trị Phiên (Authentication & Session):**
   - Đăng ký, đăng nhập bằng Email + Mật khẩu (băm `Argon2id`).
   - JWT Access Token (thời hạn 15 phút, gửi qua header `Authorization: Bearer`) + Refresh Token (thời hạn 7 ngày, lưu trong `HttpOnly; Secure; SameSite=Lax` Cookie).
   - Cơ chế Refresh Token Rotation và phát hiện tái sử dụng token (Token Reuse Detection) để thu hồi toàn bộ chuỗi phiên bị xâm phạm.
2. **Quản trị Dự án, Thành viên & Bộ đếm Mã (Projects, RBAC & Atomic Counters):**
   - CRUD Project với `key` duy nhất dạng `^[A-Z][A-Z0-9]{1,9}$` (ví dụ `SPC`).
   - Quản lý thành viên dự án với 5 vai trò: `ADMIN`, `BA`, `QA`, `DEV`, `VIEWER`.
   - Sinh mã thực thể tự động không xung đột (`SPC-REQ-001`, `SPC-TC-001`, `SPC-TR-001`, `SPC-BUG-001`) bằng atomic upsert trên bảng `project_counters`.
3. **Quản lý Requirement & Versioning:**
   - CRUD Requirement với nội dung Markdown (được sanitize chống XSS), mức ưu tiên (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`) và vòng đời trạng thái (`DRAFT`, `REVIEW`, `APPROVED`, `DEPRECATED`).
   - Lưu trữ lịch sử phiên bản bất biến trong `requirement_versions` mỗi khi nội dung hoặc tiêu đề thay đổi; hỗ trợ xem Diff giữa 2 phiên bản bất kỳ.
   - Optimistic Concurrency Control thông qua trường `version` để chặn ghi đè xung đột giữa 2 BA cùng sửa 1 Requirement.
4. **Phân tích Tác động Tự động (Impact Analysis):**
   - Trong cùng 1 PostgreSQL Transaction khi BA cập nhật Requirement: tăng `version`, lưu snapshot phiên bản, chuyển các Test Case đang liên kết sang `NEEDS_REVIEW`, ghi `audit_logs`.
   - Phát sự kiện SSE ngay sau khi transaction commit thành công.
   - Cho phép QA rà soát và xác nhận (`Acknowledge Review`) để đưa Test Case từ `NEEDS_REVIEW` về `READY` đồng thời cập nhật `linked_req_version`.
5. **Quản lý Test Case (JSONB Ordered Steps):**
   - CRUD Test Case với tiền điều kiện (Preconditions) và danh sách các bước kiểm thử (`steps` JSONB: `id`, `order`, `action`, `expectedResult`).
   - Kéo-thả sắp xếp lại thứ tự bước kiểm thử bằng `@dnd-kit/core`.
   - Liên kết nhiều-nhiều (`req_testcase_links`) giữa Requirement và Test Case trong cùng một Project.
6. **Thực thi Test Run & Snapshot Bất biến:**
   - Tạo Test Run (`PLANNED` → `IN_PROGRESS` → `COMPLETED` / `ABORTED`) bằng cách chọn tập Test Case.
   - Đóng băng bản chụp Test Case (`test_case_snapshot` JSONB) tại thời điểm đưa vào Test Run để lịch sử kiểm thử không bị biến dạng nếu Test Case gốc được sửa sau đó.
   - Ghi nhận kết quả từng bước và trạng thái tổng của Test Result (`UNTESTED`, `PASS`, `FAIL`, `BLOCKED`, `SKIPPED`) kèm thông tin môi trường (`environment`) và ghi chú thực tế (`actual_notes`).
7. **Quản lý Bug & Tạo Bug 1-Click từ Test Result:**
   - Tạo Bug tự động từ một `Test Result` có trạng thái `FAIL`: kế thừa tiêu đề gợi ý, các bước tái hiện từ `test_case_snapshot`, `expected_result`, `actual_notes`, `environment`, đồng thời gán khóa ngoại `test_result_id` và `requirement_id` (suy ra từ liên kết hoặc chọn khi có nhiều Requirement).
   - Luồng trạng thái Bug đầy đủ: `OPEN` → `IN_PROGRESS` → `FIXED` → `VERIFIED` → `CLOSED` (hỗ trợ `REOPENED` và `WONT_FIX`) với kiểm tra chuyển trạng thái theo vai trò.
   - Hỗ trợ 2 chế độ hiển thị: DataTable (TanStack Table) và Kanban Board (`@dnd-kit/core`).
8. **Traceability Matrix (RTM) & Quality Dashboard:**
   - Ma trận truy vết hai chiều: hiển thị từng Requirement cùng phiên bản hiện tại, danh sách Test Case liên kết (cảnh báo lệch phiên bản / `NEEDS_REVIEW`), kết quả Test Run gần nhất và số Bug đang mở (`OPEN`/`IN_PROGRESS`/`REOPENED`).
   - Dashboard tổng quan với biểu đồ Recharts (Tỷ lệ phủ Requirement, phân bố trạng thái Test Run, biểu đồ Bug theo mức độ nghiêm trọng) và xuất báo cáo RTM ra CSV.
9. **Audit Log & Real-time SSE Notifications:**
   - Ghi nhận nhật ký kiểm toán cho toàn bộ hành động tạo, sửa, xóa mềm, thay đổi trạng thái, phân quyền, gắn cờ review.
   - Kênh Server-Sent Events (SSE) theo Project hỗ trợ `Last-Event-ID`, heartbeat 25 giây, dọn dẹp kết nối chặt chẽ chống memory leak.
10. **UI System & Productivity UX:**
    - Dark Mode (mặc định) và Light Mode chuyển đổi qua CSS Variables.
    - Command Palette (`Ctrl+K`) để nhảy nhanh đến mã thực thể (`SPC-REQ-012`) hoặc thực thi lệnh nhanh.
    - Slide-over Drawer để xem/sửa nhanh thực thể mà không làm mất vị trí cuộn của bảng.

### 5.2. Ngoài phạm vi MVP (Out-of-Scope — Phase 2+ Roadmap)

Các tính năng sau **không** được triển khai trong MVP v1.0 nhưng kiến trúc cơ sở dữ liệu và API đã chừa không gian mở rộng sạch sẽ:

1. **Tích hợp 2 chiều bên thứ ba (External Sync):** Đồng bộ hai chiều với Jira, GitHub Issues, Linear, GitLab hoặc Slack/Microsoft Teams Webhook.
2. **Xác thực Doanh nghiệp (Enterprise SSO):** SAML 2.0, OIDC, Google/GitHub OAuth, Multi-Factor Authentication (MFA/TOTP).
3. **Đính kèm tệp nhị phân (Binary Attachments):** Upload ảnh chụp màn hình/video lên S3/MinIO cho Test Result và Bug (MVP sử dụng liên kết URL ngoài hoặc mô tả Markdown).
4. **Tích hợp CI/CD Automated Test Runner:** Webhook tiếp nhận kết quả JUnit XML / Playwright JSON / Allure report từ GitHub Actions.
5. **AI Assistant tích hợp:** Tự động sinh Test Case từ nội dung Requirement hoặc gợi ý nguyên nhân gốc của Bug.
6. **Multi-Organization Billing & Subscription:** Quản lý gói cước Stripe, giới hạn quota theo tenant, hóa đơn tự động.
7. **Horizontal SSE Scaling qua Redis Pub/Sub:** Chuyển SSE Event Bus từ in-memory single-node sang Redis Pub/Sub khi triển khai nhiều replica API.

---

## 6. Tiêu chí Thành công (Success Criteria & KPIs)

| Nhóm tiêu chí | Chỉ số đo lường (Metric) | Ngưỡng mục tiêu (Target) | Phương pháp kiểm chứng |
| :--- | :--- | :--- | :--- |
| **Tính toàn vẹn nghiệp vụ** | Tỷ lệ sai lệch trạng thái sau khi sửa Requirement | **0%** (100% Test Case liên kết phải chuyển `NEEDS_REVIEW` khi có cập nhật nội dung Requirement) | Integration test transaction rollback & commit trên PostgreSQL |
| **Độ tin cậy sinh mã** | Xung đột mã định danh khi tạo đồng thời (`SPC-*-XXX`) | **0 lỗi trùng mã** dưới tải đồng thời 50 concurrent requests/project | Concurrency integration test dùng `Promise.all` |
| **Bảo mật & Phân quyền** | Lỗ hổng IDOR xuyên Project hoặc leo thang đặc quyền | **0 lỗ hổng** vượt qua `ProjectRoleGuard` & Repository scoping | Automated RBAC & IDOR test suite cho cả 5 vai trò |
| **Hiệu năng API** | P95 Response Time cho CRUD & P95 cho Traceability Matrix (500 REQ × 1000 TC) | **< 200ms** (CRUD) và **< 400ms** (RTM & Dashboard) | Supertest + Benchmark script trên dữ liệu seed |
| **Độ ổn định Real-time** | Rò rỉ bộ nhớ / kết nối treo trên SSE sau 1.000 chu kỳ connect/disconnect | **0 dangling timers/listeners**, heap memory ổn định | Unit/Integration test kiểm tra cleanup `req.raw.on('close')` |
| **Chất lượng trải nghiệm** | Thời gian tạo Bug từ Test Result `FAIL` (so với quy trình thủ công) | Giảm xuống **≤ 2 thao tác** (1 click mở drawer điền sẵn + 1 click lưu) | Playwright E2E flow từ Execution đến Bug Creation |
