# ADR-001: Lựa chọn Drizzle ORM thay vì Prisma cho Tầng Dữ liệu PostgreSQL

- **Trạng thái:** Accepted
- **Ngày quyết định:** 2026-12-03
- **Người quyết định:** Principal System Architect
- **Liên quan:** [database-erd.md](file:///d:/Tools/SpecTrace/docs/02-architecture/database-erd.md), [04-database-drizzle.md](file:///d:/Tools/SpecTrace/.agents/rules/04-database-drizzle.md)

---

## 1. Bối cảnh (Context)

SpecTrace là hệ thống quản lý vòng đời kiểm thử chạy trên **PostgreSQL 16+** với các yêu cầu khắt khe về tầng dữ liệu:
1. **Atomic Counter Upsert:** Cần thực thi chính xác câu lệnh `INSERT ... ON CONFLICT (project_id, entity_type) DO UPDATE SET last_value = last_value + 1 RETURNING last_value` ngay bên trong transaction tạo thực thể để chống trùng mã (`SPC-REQ-001`).
2. **Truy vấn Phức tạp & Tránh N+1:** Ma trận truy vết (Traceability Matrix) và Dashboard cần các truy vấn `DISTINCT ON`, CTE / Window Functions, `COUNT(*) FILTER (WHERE ...)`, và Partial Unique Indexes (`WHERE deleted_at IS NULL`).
3. **JSONB Strongly-Typed:** Các cột `test_cases.steps`, `test_results.test_case_snapshot`, và `audit_logs.diff_json` dùng JSONB cần được định kiểu TypeScript chặt chẽ.
4. **Hiệu năng Container & Cold Start:** Backend chạy trên NestJS + Fastify trong Docker container tối giản, cần kích thước image nhỏ gọn và kiểm soát hoàn toàn SQL phát sinh.

### Các phương án đã cân nhắc
- **Phương án A — Drizzle ORM (`drizzle-orm` + `postgres` / `pg`):** TypeScript-first SQL builder + schema declaration, không cần codegen binary, kiểm soát 1-1 với câu lệnh PostgreSQL.
- **Phương án B — Prisma ORM:** Schema DSL riêng, sinh TypeScript client qua `prisma generate`, đi kèm Rust Query Engine binary.
- **Phương án C — Kysely:** Query builder thuần túy rất mạnh về SQL typing nhưng thiếu sẵn hệ thống schema/migration tích hợp gọn như Drizzle Kit.
- **Phương án D — TypeORM:** Active Record / Data Mapper truyền thống dùng decorator, dễ phát sinh N+1 ngầm và type inference yếu hơn ở các phép join phức tạp.

---

## 2. Quyết định (Decision)

Lựa chọn **Drizzle ORM** kết hợp **Drizzle Kit** làm tầng truy cập dữ liệu duy nhất cho `apps/api` trên PostgreSQL 16+.

Cụ thể:
- Định nghĩa toàn bộ bảng, enum, partial unique index và composite index bằng TypeScript trong `apps/api/src/db/schema/*.ts`.
- Mọi thao tác ghi đa bảng bắt buộc dùng `await db.transaction(async (tx) => { ... })`.
- Các truy vấn tổng hợp Dashboard / RTM dùng trực tiếp query builder của Drizzle (`sql` tagged template có parameterized binding khi cần `DISTINCT ON` hoặc `FILTER`), kết hợp kiểu `$type<T>()` cho cột JSONB.

---

## 3. Hệ quả & Đánh đổi (Consequences & Trade-offs)

### Lợi ích đạt được (Positive)
1. **Kiểm soát SQL tuyệt đối & Atomic Operations:** Viết `onConflictDoUpdate` trên `project_counters` và Partial Unique Index (`WHERE deleted_at IS NULL`) tự nhiên, tường minh như SQL thuần mà vẫn đảm bảo Type Safety.
2. **Không có Binary Engine cồng kềnh:** Image Docker API chỉ chứa mã JS/Node thuần, khởi động nhanh hơn và tiết kiệm RAM đáng kể so với Prisma Query Engine (đặc biệt có lợi khi chạy cùng Fastify).
3. **Minh bạch Hiệu năng (No Hidden N+1):** Mọi câu lệnh join, batch `inArray` đều hiện rõ trong code Repository; không có lazy-loading ngầm gây bùng nổ query.
4. **Migration SQL thuần minh bạch:** `drizzle-kit generate` xuất ra các file `.sql` chuẩn để team review thủ công trước khi chạy trên Production (phù hợp với quy trình Safe Migration).

### Đánh đổi & Rủi ro cần kiểm soát (Negative / Mitigations)
1. **Ít "ma thuật" tự động hơn Prisma:** Developer phải viết tường minh các câu join hoặc batched queries thay vì `include` lồng nhau sâu nhiều tầng.
   - *Biện pháp giảm thiểu:* Áp dụng quy chuẩn Repository trong `.agents/rules/02-backend-nestjs.md` và mẫu Anti-N+1 trong `database-erd.md`.
2. **Kỷ luật đồng bộ Migration:** Không được dùng `drizzle-kit push` lên môi trường Staging/Production vì có thể gây mất dữ liệu nếu đổi tên cột.
   - *Biện pháp giảm thiểu:* Ban hành quy trình bắt buộc tại `.agents/skills/safe-migration/SKILL.md` và CI check.
3. **Khai báo thủ công JSONB Typing:** Drizzle không tự validate JSONB tại runtime.
   - *Biện pháp giảm thiểu:* Mọi dữ liệu đầu vào ghi vào cột JSONB đều đi qua Zod schema trong `@spectrace/shared` trước khi chạm tới Repository.
