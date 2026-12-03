# ADR-003: Sử dụng pnpm + Turborepo Monorepo với Hợp đồng Zod Dùng chung (`@spectrace/shared`)

- **Trạng thái:** Accepted
- **Ngày quyết định:** 2026-12-03
- **Người quyết định:** Principal System Architect
- **Liên quan:** [system-overview.md](file:///d:/Tools/SpecTrace/docs/02-architecture/system-overview.md), [01-architecture.md](file:///d:/Tools/SpecTrace/.agents/rules/01-architecture.md)

---

## 1. Bối cảnh (Context)

SpecTrace có nhiều cấu trúc dữ liệu phức tạp dùng chung giữa Backend (`backend/` - NestJS) và Frontend (`frontend/` - Next.js), điển hình như:
- Mảng bước kiểm thử `steps` JSONB của Test Case và `stepResults` của Test Run.
- State Machine chuyển trạng thái Bug và các quy tắc chuyển tiếp hợp lệ theo vai trò.
- Bảng mã lỗi chuẩn (`ErrorCode`), Enum (`project_role`, `test_case_status`, `bug_severity`...), và hàm chuẩn hóa mã thực thể (`SPC-REQ-001`).

Nếu định nghĩa DTO/Validation tách rời ở hai repo hoặc hai thư mục độc lập, rất dễ xảy ra **Contract Drift** (Backend đổi tên field hoặc thêm enum mới nhưng Frontend vẫn gửi payload cũ hoặc không xử lý enum mới).

### Các phương án đã cân nhắc
- **Phương án A — pnpm + Turborepo Monorepo với `@spectrace/shared` (Zod-first):** Khai báo Zod schemas, enums, error codes và inferred TypeScript types tại `packages/shared`, dùng trực tiếp ở cả `nestjs-zod` (BE) và React Hook Form `zodResolver` (FE).
- **Phương án B — OpenAPI Codegen (`swagger` → `openapi-typescript`):** BE viết class-validator DTO + Swagger decorators, sinh file OpenAPI JSON rồi chạy script generate client cho FE.
- **Phương án C — tRPC:** End-to-end TypeScript RPC không qua REST.

---

## 2. Quyết định (Decision)

Lựa chọn **pnpm workspace + Turborepo Monorepo** với package dùng chung **`@spectrace/shared` (Zod-first)**:
- Toàn bộ DTO đầu vào/đầu ra, Enum, Error Codes và Pure Domain Helpers (format mã `SPC-REQ-001`, Bug transition map) đặt tại `packages/shared`.
- Backend (`backend/`) sử dụng `nestjs-zod` để tạo DTO class trực tiếp từ Zod schema (`createZodDto(CreateRequirementSchema)`).
- Frontend (`frontend/`) import chính schema đó cho `zodResolver(CreateRequirementSchema)` trong React Hook Form và typing cho TanStack Query.
- Turborepo quản lý đồ thị build (`"dependsOn": ["^build"]`) đảm bảo `@spectrace/shared` luôn được kiểm tra kiểu và build trước `backend/` và `frontend/`.

---

## 3. Hệ quả & Đánh đổi (Consequences & Trade-offs)

### Lợi ích đạt được (Positive)
1. **Single Source of Truth tại Runtime & Compile-time:** Không cần bước codegen trung gian như OpenAPI; chỉ cần sửa schema trong `packages/shared` là TypeScript compiler lập tức báo lỗi ở mọi controller và form Frontend bị ảnh hưởng.
2. **Giữ nguyên chuẩn RESTful API công khai:** Khác với tRPC, API vẫn tuân thủ RESTful (`/api/v1/...`), dễ test bằng Supertest, curl, Postman và dễ mở tích hợp Webhook/CLI ở Phase 2.
3. **Tái sử dụng Validation Logic phức tạp:** Các ràng buộc như Regex `project.key` (`^[A-Z][A-Z0-9]{1,9}$`), cấu trúc `steps` JSONB tối thiểu 1 bước, và bảng `ALLOWED_BUG_TRANSITIONS` chỉ cần viết và unit-test 1 lần duy nhất trong `packages/shared`.

### Đánh đổi & Rủi ro cần kiểm soát (Negative / Mitigations)
1. **Nguy cơ lọt code phụ thuộc Node/Browser vào `packages/shared`:** Nếu vô tình import Drizzle, NestJS, hoặc React vào `packages/shared`, build của phía còn lại sẽ gãy ngay.
   - *Biện pháp giảm thiểu:* `packages/shared` chỉ được phép phụ thuộc `zod` (zero framework dependencies). Quy định cứng trong `.agents/rules/01-architecture.md`.
2. **Thứ tự build Docker Multi-stage:** Docker build cho `backend/` hoặc `frontend/` phải mang theo `packages/shared`.
   - *Biện pháp giảm thiểu:* Dùng `turbo prune --scope=@spectrace/api --docker` và `turbo prune --scope=@spectrace/web --docker` như thiết kế tại [deployment-runbook.md](file:///d:/Tools/SpecTrace/docs/04-operations/deployment-runbook.md).
3. **Kỷ luật Contract-First:** Mọi thay đổi API phải cập nhật `packages/shared` trước rồi mới sửa BE/FE.
   - *Biện pháp giảm thiểu:* Ép buộc qua quy tắc `.agents/rules/01-architecture.md` và skill `.agents/skills/scaffold-feature/SKILL.md`.
