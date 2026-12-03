# Hệ thống Thiết kế Giao diện (UI Design System) — SpecTrace

**Phiên bản tài liệu:** 1.0.0  
**Phong cách chủ đạo:** Modern Technical Minimalism (Lấy cảm hứng từ Linear & Vercel)  
**Stack UI:** Next.js App Router, Tailwind CSS v4, `shadcn/ui`, `Inter` + `JetBrains Mono`  

---

## 1. Triết lý Thiết kế (Design Philosophy)

1. **Mật độ thông tin cao nhưng thoáng (High Density, Zero Clutter):** Phục vụ kỹ sư BA, QA, DEV làm việc hàng giờ với danh sách lớn và ma trận truy vết. Dùng viền mỏng `1px` thay cho shadow nặng nề.
2. **Dark Mode là Mặc định (Dark-First + Full Light Mode):** Giảm mỏi mắt khi làm việc lâu, đồng thời cung cấp Light Mode chuẩn WCAG AA thông qua CSS Variables (`[data-theme="dark"]` và `[data-theme="light"]`).
3. **Bất biến Ngữ cảnh (Context Preservation):** Khi người dùng đang lọc bảng Requirements hoặc Traceability Matrix, việc mở xem/sửa một item sử dụng **Slide-over Drawer** ở cạnh phải thay vì chuyển trang hoàn toàn, giúp giữ nguyên vị trí cuộn và bộ lọc.
4. **Bàn phím là Công dân Hạng nhất (Keyboard-First):** Hỗ trợ `Ctrl+K` / `Cmd+K` Command Palette để nhảy tới bất kỳ mã nào (`SPC-REQ-004`, `SPC-BUG-012`) chỉ bằng 2 giây gõ phím.

---

## 2. Hệ thống Design Tokens (Color Palette & CSS Variables)

### 2.1. Bảng Màu Đầy đủ (Dark Mode & Light Mode)

| Token Name (CSS Variable) | Dark Mode (Default) | Light Mode | Mục đích sử dụng |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#09090B` | `#FAFAFA` | Nền chính toàn trang (App canvas) |
| `--bg-surface` | `#111114` | `#FFFFFF` | Nền Card, Table, Sidebar, Drawer |
| `--bg-elevated` | `#18181B` | `#F4F4F5` | Nền Topbar, Table Header, Command Palette, Input |
| `--bg-hover` | `#202024` | `#E4E4E7` | Trạng thái Hover trên hàng bảng / menu item |
| `--bg-active` | `#27272A` | `#D4D4D8` | Trạng thái Active / Selected row |
| `--border-subtle` | `#27272A` | `#E4E4E7` | Đường viền 1px phân tách mặc định |
| `--border-strong` | `#3F3F46` | `#D4D4D8` | Viền Input khi focus / Divider nhấn mạnh |
| `--text-primary` | `#FAFAFA` | `#09090B` | Tiêu đề, nội dung chính |
| `--text-secondary` | `#A1A1AA` | `#52525B` | Nhãn phụ, mô tả ngắn, metadata |
| `--text-muted` | `#71717A` | `#71717A` | Placeholder, timestamp phụ, keyboard shortcut |
| `--accent-primary` | `#6366F1` | `#4F46E5` | Primary CTA Button, Active Tab, Focus Ring |
| `--accent-hover` | `#818CF8` | `#4338CA` | Hover trên nút Primary |
| `--accent-subtle` | `#6366F126` | `#4F46E51A` | Nền badge / pill highlight |
| `--status-success` | `#10B981` | `#059669` | `PASS`, `READY`, `APPROVED`, `VERIFIED` |
| `--status-success-bg` | `#10B9811F` | `#10B9811A` | Nền badge thành công |
| `--status-warning` | `#F59E0B` | `#D97706` | `NEEDS_REVIEW`, `REVIEW`, `IN_PROGRESS`, Version Drift |
| `--status-warning-bg` | `#F59E0B1F` | `#F59E0B1A` | Nền badge cảnh báo (nhấn mạnh Impact Analysis) |
| `--status-danger` | `#EF4444` | `#DC2626` | `FAIL`, `OPEN`, `REOPENED`, `BLOCKER`, `CRITICAL` |
| `--status-danger-bg` | `#EF44441F` | `#EF44441A` | Nền badge lỗi / thất bại |
| `--status-info` | `#3B82F6` | `#2563EB` | `FIXED`, `PLANNED`, thông báo SSE thông thường |
| `--status-info-bg` | `#3B82F61F` | `#3B82F61A` | Nền badge thông tin |
| `--status-blocked` | `#8B5CF6` | `#7C3AED` | `BLOCKED` trong Test Run |
| `--status-neutral` | `#71717A` | `#52525B` | `DRAFT`, `UNTESTED`, `SKIPPED`, `CLOSED`, `DEPRECATED`, `WONT_FIX` |

### 2.2. Quy tắc Áp dụng Tailwind CSS v4 (`@theme`)
- Toàn bộ component **bắt buộc** dùng semantic classes (`bg-canvas`, `bg-surface`, `border-subtle`, `text-primary`, `text-accent`) ánh xạ tới CSS variables trong `globals.css`.
- **Cấm** hardcode mã hex màu trực tiếp trong file `.tsx` (ngoại trừ cấu hình biểu đồ Recharts đọc từ token CSS variable hoặc map token).

---

## 3. Typography, Spacing & Elevation

### 3.1. Hệ thống Font chữ
- **UI Sans Font:** `Inter` (`--font-sans`) — dùng cho toàn bộ tiêu đề, nhãn, nội dung Markdown, nút bấm.
- **Monospace Font:** `JetBrains Mono` (`--font-mono`) — bắt buộc dùng cho:
  - Mã thực thể (`SPC-REQ-001`, `SPC-TC-014`, `SPC-BUG-009`).
  - Số phiên bản (`v1`, `v2 → v3`) và nội dung Diff.
  - Con số thống kê trên KPI Cards & Bảng (`tabular-nums`).
  - Phím tắt (`Ctrl+K`, `Esc`).

### 3.2. Thang Kích thước Chữ (Type Scale)
| Vai trò | Size / Line Height | Weight | Tracking |
| :--- | :--- | :--- | :--- |
| Page Title | `20px / 28px` | `600` (SemiBold) | `-0.02em` |
| Section / Drawer Title | `16px / 24px` | `600` (SemiBold) | `-0.01em` |
| Body / Table Cell | `14px / 20px` | `400` (Regular) | `0` |
| Dense UI / Filter Label | `13px / 18px` | `500` (Medium) | `0` |
| Badge / Mono Code / Meta | `12px / 16px` | `500` (Medium) | `0.01em` |

### 3.3. Spacing & Bo góc (Radius)
- **Hệ lưới:** Bội số `4px` (`4, 8, 12, 16, 20, 24, 32px`).
- **Border Radius:**
  - Nút, Input, Select: `6px` (`rounded-md`).
  - Card, Table Container, Modal: `8px` (`rounded-lg`).
  - Badge / Status Pill: `9999px` (pill) cho trạng thái vòng đời; `4px` (`rounded`) cho mã code `SPC-REQ-001`.
- **Elevation (Bóng đổ):** Hạn chế tối đa `box-shadow`; chỉ dùng `0 8px 24px rgba(0, 0, 0, 0.35)` cho Popover, Dropdown, Command Palette và Slide-over Drawer trên nền Dark Mode.

---

## 4. Kiến trúc Layout & Component Cốt lõi

### 4.1. App Shell (Khung Ứng dụng Chính)

```text
+-----------------------------------------------------------------------+
| [Sidebar 240px] | [Topbar 48px: Project Switcher | Breadcrumb | Ctrl+K|
|                 |       SSE Dot | EN/VI Switcher | Theme | User Avatar] |
| - Dashboard     +-----------------------------------------------------+
| - Requirements  |                                                     |
| - Test Cases    |  Main Workspace Content (max-width fluid, p-6)      |
|   (Badge: 3     |  +-----------------------------------------------+  |
|    NEEDS_REV)   |  | Filter Toolbar                                |  |
| - Test Runs     |  +-----------------------------------------------+  |
| - Bugs (Kanban) |  | TanStack DataTable / Kanban / RTM Grid        |  |
| - Traceability  |  |                                               |  |
| - Audit Logs    |  |                       +-------------------+   |  |
| - Settings      |  |                       | Slide-over Drawer |   |  |
+-----------------+--------------------------+-------------------+---+--+
```

- **Sidebar:** Chiều rộng `240px` (có thể thu gọn thành `64px` icon-only). Mục `Test Cases` hiển thị badge đếm số Test Case đang `NEEDS_REVIEW` bằng màu `--status-warning` theo thời gian thực.
- **Topbar (`48px`):**
  - Trái: Project Switcher dropdown + Breadcrumb hiện tại.
  - Phải: Nút giả lập thanh tìm kiếm `Search or jump... [Ctrl+K]`, đèn báo trạng thái SSE (Xanh lá = Live, Vàng = Reconnecting), **nút chuyển ngôn ngữ `EN / VI`**, nút chuyển Dark/Light Mode, User Menu. (Nút chuyển `EN / VI` cũng được đặt tại trang `/login` để người dùng chọn ngôn ngữ trước khi đăng nhập).

### 4.2. Command Palette (`Ctrl+K` / `Cmd+K`)
- Bật qua phím tắt toàn cục hoặc click thanh Topbar.
- Nhóm kết quả:
  1. **Jump to Entity:** Nhập mã (`SPC-REQ-`, `SPC-BUG-`) hoặc từ khóa để mở thẳng Slide-over Drawer hoặc trang chi tiết.
  2. **Quick Actions:** *Create Requirement*, *Create Test Case*, *Create Test Run*, *Open Impact Queue (NEEDS_REVIEW)*.
  3. **Navigation & Theme:** Chuyển nhanh giữa các trang và Toggle Dark/Light Mode.

### 4.3. Slide-over Drawer (Ngăn kéo Chi tiết Phải)
- Độ rộng tiêu chuẩn: `520px` (xem nhanh Bug / Test Case) và `680px` (chỉnh sửa Requirement Markdown + xem Version Diff).
- Đóng bằng phím `Esc` hoặc click backdrop; cảnh báo xác nhận nếu form đang có thay đổi chưa lưu (`isDirty`).

### 4.4. DataTable (`TanStack Table v8`)
- Chiều cao hàng (Row Height): `42px` (mật độ compact kỹ thuật).
- Cột đầu tiên luôn là mã định danh `code` viết bằng `JetBrains Mono` cố định độ rộng (`118px`).
- Thanh toolbar trên bảng gồm: Ô tìm kiếm debounce `300ms`, Faceted Filter pills (`Status`, `Priority`, `NEEDS_REVIEW`), nút `View` (ẩn/hiện cột), và nút Primary CTA ở góc phải.

### 4.5. Kanban Board (`@dnd-kit/core`) cho Bug Tracking
- Các cột mặc định: `OPEN` | `IN_PROGRESS` | `FIXED` | `VERIFIED` | `REOPENED` (có nút toggle ẩn/hiện `CLOSED` & `WONT_FIX` để tránh làm chật bảng).
- Thẻ Bug hiển thị: Mã `SPC-BUG-XXX`, badge Severity, Tiêu đề (tối đa 2 dòng), Avatar Assignee, và link pill nhỏ trỏ về `SPC-TR-XXX` hoặc `SPC-REQ-XXX` nếu được tạo từ Test Run.
- Khi đang kéo thẻ, các cột hợp lệ theo Bug State Machine + Role của user sáng viền `--accent-primary`; cột không hợp lệ giảm opacity và hiện icon khóa.

### 4.6. Traceability Matrix (RTM Grid)
- Cột trái (Requirement Code + Title + Version) dùng `position: sticky; left: 0` trên nền `--bg-surface`.
- Ô liên kết Test Case hiển thị các pill dạng `SPC-TC-001 [READY]` hoặc `SPC-TC-002 [NEEDS_REVIEW ⚠ v1→v2]` (màu vàng cảnh báo nổi bật).
- Click vào bất kỳ pill nào (`REQ`, `TC`, `TR`, `BUG`) đều mở ngay Slide-over Drawer tương ứng để xem thông tin chi tiết.

---

## 5. Quy tắc Tương tác: Optimistic UI & Trạng thái Giao diện

### 5.1. Khi nào dùng Optimistic UI vs Server-Confirmed Update
| Thao tác | Chiến lược UI | Lý do |
| :--- | :--- | :--- |
| Kéo-thả sắp xếp thứ tự `steps` trong Test Case | **Optimistic UI** (cập nhật state cục bộ trước, gửi PATCH sau) | Phản hồi mượt 60fps; rollback nếu API lỗi |
| Kéo-thả thẻ Bug trên Kanban | **Optimistic UI** kèm RBAC guard trước khi drop | Trải nghiệm mượt; tự động trả thẻ về cột cũ + Toast nếu API trả `403`/`422` |
| Chấm kết quả từng bước trong Test Run | **Optimistic UI** per-row với trạng thái saving nhỏ | QA chấm liên tục nhiều bước không bị khựng |
| Cập nhật nội dung Requirement (Bump Version) | **Server-Confirmed** (hiện loading trên nút Save) | Cần kiểm tra Optimistic Lock (`expectedVersion`) và nhận chính xác số lượng Test Case bị flag `NEEDS_REVIEW` từ transaction |
| Tạo Bug 1-Click từ Test Result `FAIL` | **Server-Confirmed** (chờ sinh mã `SPC-BUG-XXX`) | Cần mã chính thức từ `project_counters` trước khi hiển thị pill liên kết |

### 5.2. Quy tắc Xử lý 3 Trạng thái Bắt buộc (Loading / Empty / Error)
1. **Loading State:**
   - Dùng **Skeleton placeholders** mô phỏng đúng kích thước hàng bảng (`42px`) hoặc thẻ Kanban.
   - Cấm dùng full-screen blocking spinner khi chuyển trang trong App Shell hoặc khi Refetch ngầm (chỉ hiện thanh tiến trình mỏng hoặc spinner nhỏ trên toolbar).
2. **Empty State:**
   - Luôn có Icon minh họa nhẹ (`stroke-width: 1.5`), tiêu đề rõ nguyên nhân (phân biệt *"Chưa có Requirement nào trong dự án"* vs *"Không tìm thấy kết quả khớp bộ lọc hiện tại"*), và nút hành động trực tiếp (*"+ Tạo Requirement đầu tiên"* hoặc *"Xóa bộ lọc"*).
3. **Error State:**
   - **Form Error:** Validate tức thì bằng Zod (`zodResolver`) hiển thị dưới từng input bằng màu `--status-danger`.
   - **Mutation Error:** Bắt mã lỗi chuẩn từ Error Envelope (`RESOURCE_CONFLICT`, `REQ_VERSION_CONFLICT`, `PROJECT_FORBIDDEN_ROLE`, ...) để hiện Toast hoặc Banner xử lý cụ thể (VD: nút *"Tải lại phiên bản mới nhất"*).
   - **Query / Render Error:** Component Error Boundary tại từng vùng workspace kèm nút *"Thử lại"* và hiển thị `requestId` nếu có.

### 5.3. URL State & Route Resilience (Next.js App Router)
1. **Đồng bộ URL `searchParams`:** Toàn bộ trạng thái bộ lọc (`status`, `priority`, `filter`), từ khóa tìm kiếm (`q`), phân trang (`page`, `limit`), và ID thực thể đang mở trong Slide-over Drawer (`?drawerId=...` hoặc `?selected=...`) **bắt buộc** đồng bộ với URL `searchParams` để hỗ trợ F5 reload và chia sẻ link trực tiếp.
2. **Route Group Resilience Files:** Mỗi route group chính trong `frontend/src/app/` bắt buộc có đầy đủ:
   - `loading.tsx`: Skeleton UI khớp layout bảng/Kanban.
   - `error.tsx`: Error Boundary thân thiện kèm nút Reset/Retry và hiển thị `x-request-id`.
   - `not-found.tsx`: Trang 404 điều hướng an toàn về danh sách Project.

---

## 6. Quy chuẩn Đa ngôn ngữ (i18n — `next-intl` Cookie-Based)

1. **Cơ chế Cookie-Based (Không dùng URL Prefix):**
   - Sử dụng thư viện `next-intl` đọc locale từ cookie `NEXT_LOCALE` (mặc định `en`, hỗ trợ `en` và `vi`).
   - **Không** thêm `/en/` hay `/vi/` vào URL path nhằm giữ sạch cấu trúc routing và bảo toàn URL `searchParams` (`?drawerId=...`, bộ lọc bảng, phân trang).
   - Khi người dùng bấm **Language Switcher (`EN / VI`)** ở Topbar hoặc trang `/login`: client set cookie `NEXT_LOCALE=<en|vi>` (`Path=/; Max-Age=31536000; SameSite=Lax`) và gọi `router.refresh()` để Server Components và Client Components tải lại đúng bộ từ điển.
2. **Cấu trúc File Dịch & Namespace (`frontend/messages/`):**
   - Duy trì 2 file đồng bộ: `frontend/messages/en.json` và `frontend/messages/vi.json`.
   - Chia theo 10 namespace chuẩn: `common`, `auth`, `projects`, `requirements`, `testCases`, `testRuns`, `bugs`, `matrix`, `notifications`, `errors`.
3. **Type-Safety & Cấm Hardcode Text UI:**
   - Bật type-safety cho translation keys thông qua khai báo `IntlMessages` (`global.d.ts` ánh xạ trực tiếp tới `messages/en.json`) để TypeScript báo lỗi compile-time nếu thiếu key hoặc gõ sai namespace.
   - **Cấm** hardcode chuỗi hiển thị UI trực tiếp trong JSX (nhãn nút, tiêu đề cột, badge trạng thái, empty state, toast, validation message).
   - Phạm vi chỉ áp dụng cho UI, trạng thái, thông báo, error mapping (`errors.<CODE>`) và form validation; không dịch nội dung dữ liệu do người dùng nhập.
4. **Quy tắc Format Ngày/Giờ theo Locale:**
   - Mọi mốc thời gian `TIMESTAMPTZ` (UTC) từ Backend được định dạng trên client bằng `useFormatter()` của `next-intl` (hoặc `Intl.DateTimeFormat(locale, ...)`):
     - Locale `en`: hiển thị theo chuẩn tiếng Anh (VD: `Dec 3, 2026, 11:30 PM`).
     - Locale `vi`: hiển thị theo chuẩn tiếng Việt (VD: `03/12/2026, 23:30`).
