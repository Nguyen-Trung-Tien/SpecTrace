# Ma trận Phân quyền (RBAC Matrix) & Quy tắc Chống IDOR — SpecTrace

**Phiên bản tài liệu:** 1.0.0  
**Trạng thái:** Approved (Single Source of Truth)  
**Tham chiếu:** [requirements-spec.md](file:///d:/Tools/SpecTrace/docs/01-prd/requirements-spec.md), [api-conventions.md](file:///d:/Tools/SpecTrace/docs/02-architecture/api-conventions.md)

---

## 1. Mô hình Phân quyền theo Dự án (Project-Scoped RBAC)

SpecTrace áp dụng mô hình **Project-Scoped RBAC**:
- Một tài khoản (`users`) khi đăng nhập chỉ có quyền cơ bản là tạo Project mới và xem danh sách các Project mà mình là thành viên (`project_members`).
- Mọi quyền hạn nghiệp vụ (`ADMIN`, `BA`, `QA`, `DEV`, `VIEWER`) đều được gắn theo cặp `(project_id, user_id)` trong bảng `project_members`.
- Một người dùng có thể đồng thời là `BA` trong Project `SPC` và là `VIEWER` trong Project `PAY`. Không có khái niệm "Super Admin" vượt mặt kiểm tra thành viên Project trên các endpoint dữ liệu nghiệp vụ.

### Định nghĩa 5 Vai trò (`project_role`)

| Vai trò | Tên đầy đủ | Trách nhiệm cốt lõi |
| :--- | :--- | :--- |
| **`ADMIN`** | Project Administrator | Toàn quyền cấu hình dự án, quản lý thành viên/vai trò, xóa mềm/khôi phục thực thể và can thiệp khẩn cấp mọi trạng thái. |
| **`BA`** | Business Analyst | Sở hữu Requirement: tạo, sửa nội dung (kích hoạt versioning & impact analysis), phê duyệt (`APPROVED`), tạo/liên kết tài liệu đặc tả. |
| **`QA`** | Quality Assurance / QC | Sở hữu Test Case, Test Run và quy trình Verify Bug: thiết kế bước kiểm thử, xác nhận rà soát (`Acknowledge Review`), thực thi Run, tạo Bug 1-Click, verify/đóng Bug. |
| **`DEV`** | Developer | Sở hữu quá trình sửa Bug: nhận Bug (`IN_PROGRESS`), đánh dấu đã sửa (`FIXED`), tạo Bug mới nếu phát hiện thêm lỗi khi dev, xem Requirement & Test Case để đối chiếu. |
| **`VIEWER`** | Stakeholder / Observer | Chỉ đọc (Read-only): xem Requirement, Test Case, Test Run, Bug, Traceability Matrix, Dashboard, Export CSV và nhận luồng SSE. |

---

## 2. Ma trận Phân quyền Chi tiết theo Tài nguyên (Resource Permission Matrix)

Quy ước ký hiệu:
- **✓ (Allowed):** Được phép thực hiện đầy đủ trên Project mà user là thành viên.
- **✗ (Denied):** Từ chối với HTTP `403 PROJECT_FORBIDDEN_ROLE`.
- **Cond (Conditional):** Được phép kèm điều kiện nghiệp vụ cụ thể (ghi chú ngay bên dưới bảng).

### 2.1. Project, Members, Audit & SSE

| Tài nguyên & Hành động | `ADMIN` | `BA` | `QA` | `DEV` | `VIEWER` | Ghi chú / Quy tắc kiểm tra |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| Xem chi tiết Project | ✓ | ✓ | ✓ | ✓ | ✓ | Bắt buộc là thành viên `project_members` |
| Cập nhật tên / mô tả Project | ✓ | ✗ | ✗ | ✗ | ✗ | Không cho phép đổi `project.key` nếu đã có counter > 0 |
| Xóa mềm (Archive) Project | ✓ | ✗ | ✗ | ✗ | ✗ | Yêu cầu nhập xác nhận tên/key Project |
| Xem danh sách thành viên | ✓ | ✓ | ✓ | ✓ | ✓ | Chỉ trả về `id, fullName, email, role, joinedAt` |
| Mời thành viên mới vào Project | ✓ | ✗ | ✗ | ✗ | ✗ | Email phải tồn tại trong `users` (hoặc tạo invite) |
| Thay đổi vai trò thành viên | ✓ | ✗ | ✗ | ✗ | ✗ | Chặn nếu làm Project mất `ADMIN` cuối cùng (`409 PROJECT_LAST_ADMIN`) |
| Xóa thành viên khỏi Project | ✓ | ✗ | ✗ | ✗ | ✗ | Chặn nếu là `ADMIN` cuối cùng (`409 PROJECT_LAST_ADMIN`) |
| Xem Audit Logs của Project | ✓ | ✓ | ✓ | ✓ | ✓ | Chỉ đọc, bất biến hoàn toàn |
| Kết nối luồng SSE Events | ✓ | ✓ | ✓ | ✓ | ✓ | Tối đa 5 kết nối SSE đồng thời / 1 user |

### 2.2. Requirements & Versioning

| Tài nguyên & Hành động | `ADMIN` | `BA` | `QA` | `DEV` | `VIEWER` | Ghi chú / Quy tắc kiểm tra |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| Xem danh sách, chi tiết, lịch sử Version & Diff | ✓ | ✓ | ✓ | ✓ | ✓ | Loại bỏ bản ghi `deleted_at IS NOT NULL` |
| Tạo Requirement mới | ✓ | ✓ | ✗ | ✗ | ✗ | Tự động sinh `SPC-REQ-XXX` và `version = 1` |
| Sửa nội dung Requirement (kích hoạt Impact Analysis) | ✓ | ✓ | ✗ | ✗ | ✗ | Yêu cầu `expectedVersion`; tăng version + gắn cờ TC |
| Đổi trạng thái Requirement (`DRAFT` ↔ `REVIEW` ↔ `APPROVED` ↔ `DEPRECATED`) | ✓ | ✓ | ✗ | ✗ | ✗ | Không tăng version nếu nội dung không đổi |
| Xóa mềm Requirement | ✓ | ✓ | ✗ | ✗ | ✗ | Ghi `deleted_at = NOW()` và `audit_logs` |

### 2.3. Test Cases & Requirement Links

| Tài nguyên & Hành động | `ADMIN` | `BA` | `QA` | `DEV` | `VIEWER` | Ghi chú / Quy tắc kiểm tra |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| Xem danh sách & chi tiết Test Case | ✓ | ✓ | ✓ | ✓ | ✓ | Bao gồm danh sách `steps` JSONB và Requirement liên kết |
| Tạo Test Case mới | ✓ | ✗ | ✓ | ✗ | ✗ | Tự động sinh `SPC-TC-XXX` |
| Sửa thông tin & sắp xếp lại `steps` JSONB | ✓ | ✗ | ✓ | ✗ | ✗ | Chuẩn hóa `order = 1..N` ở Backend |
| Liên kết / Hủy liên kết Test Case ↔ Requirement | ✓ | ✓ | ✓ | ✗ | ✗ | Cả REQ và TC phải thuộc cùng `project_id` |
| Xác nhận rà soát (`Acknowledge Review`: `NEEDS_REVIEW` → `READY`) | ✓ | ✗ | ✓ | ✗ | ✗ | Chỉ áp dụng cho Test Case đang ở `NEEDS_REVIEW` |
| Chuyển trạng thái Test Case (`DRAFT`/`READY`/`DEPRECATED`) | ✓ | ✗ | ✓ | ✗ | ✗ | Không cho phép nhảy trực tiếp sang `NEEDS_REVIEW` thủ công (trừ hệ thống hoặc Admin nếu cần) |
| Xóa mềm Test Case | ✓ | ✗ | ✓ | ✗ | ✗ | Không làm ảnh hưởng snapshot đã đóng băng trong Test Run |

### 2.4. Test Runs & Test Results Execution

| Tài nguyên & Hành động | `ADMIN` | `BA` | `QA` | `DEV` | `VIEWER` | Ghi chú / Quy tắc kiểm tra |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| Xem danh sách Test Run & kết quả chi tiết | ✓ | ✓ | ✓ | ✓ | ✓ | Hiển thị từ `test_case_snapshot` |
| Tạo Test Run mới & đóng băng Snapshot | ✓ | ✗ | ✓ | ✗ | ✗ | Tự động sinh `SPC-TR-XXX` |
| Cập nhật tên/mô tả Test Run | ✓ | ✗ | ✓ | ✗ | ✗ | Chặn nếu Test Run đã `COMPLETED` hoặc `ABORTED` |
| Thực thi & Chấm kết quả từng bước (`PASS`/`FAIL`/`BLOCKED`/`SKIPPED`) | ✓ | ✗ | ✓ | ✗ | ✗ | Tự động chuyển Run từ `PLANNED` → `IN_PROGRESS` |
| Đóng Test Run (`COMPLETED` / `ABORTED`) | ✓ | ✗ | ✓ | ✗ | ✗ | Gán `completed_at = NOW()` |
| Xóa mềm Test Run | ✓ | ✗ | ✗ | ✗ | ✗ | Chỉ `ADMIN` để bảo toàn bằng chứng kiểm thử |

### 2.5. Bugs, Traceability Matrix & Dashboard

| Tài nguyên & Hành động | `ADMIN` | `BA` | `QA` | `DEV` | `VIEWER` | Ghi chú / Quy tắc kiểm tra |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| Xem danh sách Bug (Table / Kanban) & chi tiết | ✓ | ✓ | ✓ | ✓ | ✓ | - |
| Tạo Bug thủ công | ✓ | ✓ | ✓ | ✓ | ✗ | Tự động sinh `SPC-BUG-XXX` |
| Tạo Bug 1-Click từ `Test Result = FAIL` | ✓ | ✗ | ✓ | ✗ | ✗ | Yêu cầu `test_result.status === 'FAIL'` |
| Sửa nội dung Bug (title, description, severity, assignee) | ✓ | ✗ | ✓ | ✓ | ✗ | DEV chỉ sửa hoặc gán người xử lý; QA sửa đầy đủ |
| Chuyển trạng thái Bug | Cond | Cond | Cond | Cond | ✗ | Xem chi tiết tại Mục 3 (Bug State Transition Matrix) |
| Xóa mềm Bug | ✓ | ✗ | ✗ | ✗ | ✗ | Chỉ `ADMIN` |
| Xem Traceability Matrix (RTM) & Dashboard | ✓ | ✓ | ✓ | ✓ | ✓ | - |
| Export Traceability Matrix ra CSV | ✓ | ✓ | ✓ | ✓ | ✓ | CSV được sanitize chống Formula Injection |

---

## 3. Ma trận Chuyển Trạng thái Bug theo Vai trò (Bug Transition RBAC)

Hệ thống kiểm tra **hai lớp** khi gọi `PATCH /api/v1/projects/:projectId/bugs/:bugId/transition`:
1. **State Machine Validity:** Cặp `(fromStatus, toStatus)` có nằm trong đồ thị chuyển đổi hợp lệ hay không (`422 BUG_INVALID_TRANSITION`).
2. **Role Authorization:** Vai trò của user hiện tại có quyền thực hiện cạnh chuyển đổi đó hay không (`403 PROJECT_FORBIDDEN_ROLE`).

| Trạng thái hiện tại (`from`) | Trạng thái đích (`to`) | Vai trò được phép | Ý nghĩa nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `OPEN` | `IN_PROGRESS` | `DEV`, `ADMIN` | Developer tiếp nhận và bắt đầu sửa lỗi |
| `OPEN` | `WONT_FIX` | `DEV`, `QA`, `ADMIN` | Xác nhận không sửa (cần ghi chú lý do) |
| `IN_PROGRESS` | `OPEN` | `DEV`, `ADMIN` | Trả lại hàng đợi khi chưa thể xử lý |
| `IN_PROGRESS` | `FIXED` | `DEV`, `ADMIN` | Developer hoàn thành bản vá, chờ QA kiểm tra |
| `IN_PROGRESS` | `WONT_FIX` | `DEV`, `ADMIN` | Hủy xử lý theo quyết định kỹ thuật |
| `FIXED` | `VERIFIED` | `QA`, `ADMIN` | QA chạy lại test và xác nhận lỗi đã hết |
| `FIXED` | `REOPENED` | `QA`, `ADMIN` | QA kiểm tra lại nhưng lỗi vẫn tái diễn |
| `VERIFIED` | `CLOSED` | `QA`, `ADMIN` | QA đóng hoàn tất hồ sơ Bug |
| `VERIFIED` | `REOPENED` | `QA`, `ADMIN` | Phát hiện hồi quy (regression) trước khi đóng |
| `REOPENED` | `IN_PROGRESS` | `DEV`, `ADMIN` | Developer tiếp nhận sửa lại |
| `REOPENED` | `WONT_FIX` | `DEV`, `QA`, `ADMIN` | Đóng băng hướng xử lý |
| `WONT_FIX` | `CLOSED` | `QA`, `ADMIN` | QA đồng ý đóng Bug dạng không sửa |
| `WONT_FIX` | `REOPENED` | `QA`, `BA`, `ADMIN` | BA/QA yêu cầu xem xét mở lại Bug |
| `CLOSED` | `REOPENED` | `QA`, `BA`, `ADMIN` | Mở lại Bug đã đóng khi tái xuất hiện ở phiên bản mới |

---

## 4. Quy tắc Phòng chống IDOR (Anti-IDOR Defense-in-Depth)

**IDOR (Insecure Direct Object Reference)** xảy ra nếu kẻ tấn công thay đổi UUID của Project hoặc thực thể con (ví dụ `:reqId`, `:bugId`, `:resultId`) sang một UUID thuộc Project khác mà họ không có quyền. SpecTrace áp dụng **3 lớp phòng thủ bắt buộc**:

```mermaid
flowchart TD
    REQ["HTTP Request (/api/v1/projects/:projectId/...)"] --> L1["Lop 1: JwtAuthGuard & ProjectRoleGuard"]
    L1 -->|"Kiem tra membership (userId, projectId) & @Roles"| L2["Lop 2: Service Ownership & Cross-Entity Check"]
    L2 -->|"Xac minh tat ca ID tham chieu cung projectId"| L3["Lop 3: Drizzle Repository Scoping"]
    L3 -->|"Bat buoc WHERE project_id = :projectId AND deleted_at IS NULL"| DB[("PostgreSQL 16")]
```

### Quy tắc triển khai bắt buộc cho mọi Developer & AI Agent

1. **Lớp 1 — Route URL & `ProjectRoleGuard`:**
   - **Mọi** endpoint tài nguyên nghiệp vụ đều phải nằm dưới tiền tố `/api/v1/projects/:projectId/...`. Không thiết kế endpoint phẳng dạng `/api/v1/bugs/:bugId` tách rời `projectId`.
   - `ProjectRoleGuard` đọc `request.user.id` (từ JWT) và `request.params.projectId` (đã validate chuẩn UUID v4), truy vấn bảng `project_members` (kèm kiểm tra `projects.deleted_at IS NULL`).
   - Nếu user không thuộc Project → trả về `403 PROJECT_ACCESS_DENIED` (hoặc `404 PROJECT_NOT_FOUND` nếu Project không tồn tại).
   - Nếu role của user không nằm trong metadata `@Roles(...)` của handler → trả về `403 PROJECT_FORBIDDEN_ROLE`.

2. **Lớp 2 — Cross-Entity Reference Validation (Tầng Service):**
   - Khi một thao tác liên kết 2 thực thể (ví dụ `linkRequirementToTestCase(projectId, reqId, tcId)`, `createTestRun(projectId, testCaseIds)`, `createBugFromResult(projectId, resultId, requirementId)`):
     - Phải truy vấn và xác nhận **mọi** thực thể tham chiếu đều có `entity.projectId === projectId` và `entity.deletedAt === null`.
     - Tuyệt đối không tin tưởng `projectId` gửi trong JSON body; luôn lấy `projectId` từ route param đã được `ProjectRoleGuard` xác thực.

3. **Lớp 3 — Mandatory Repository Scoping (Tầng Repository):**
   - Mọi phương thức `findById`, `update`, `softDelete` trong Repository **bắt buộc** nhận tham số đầu tiên là `projectId: string` và gộp điều kiện `and(eq(table.id, id), eq(table.projectId, projectId), isNull(table.deletedAt))`.
   - Cấm viết các hàm repository như `findRequirementById(id: string)` thiếu `projectId`.
   - Nếu truy vấn có `projectId` không trả về bản ghi nào (kể cả khi `id` tồn tại ở Project khác), trả về `404 <ENTITY>_NOT_FOUND` để không làm rò rỉ thông tin tồn tại của UUID thuộc tenant/project khác.
