# ADR-002: Sử dụng Server-Sent Events (SSE) cho Luồng Thông báo Thời gian thực

- **Trạng thái:** Accepted
- **Ngày quyết định:** 2026-12-03
- **Người quyết định:** Principal System Architect
- **Liên quan:** [system-overview.md](file:///d:/Tools/SpecTrace/docs/02-architecture/system-overview.md), [05-security-and-errors.md](file:///d:/Tools/SpecTrace/.agents/rules/05-security-and-errors.md)

---

## 1. Bối cảnh (Context)

Trong SpecTrace, nhu cầu giao tiếp thời gian thực tập trung vào kịch bản **Server-to-Client Push**:
- Khi BA cập nhật Requirement và kích hoạt Impact Analysis, QA đang mở danh sách Test Case hoặc Traceability Matrix cần nhận cảnh báo tức thì và tự động làm mới cache TanStack Query.
- Khi QA tạo Bug từ Test Run hoặc Developer đổi trạng thái Bug sang `FIXED`, các thành viên khác trong Project thấy bảng Kanban/Danh sách cập nhật mà không cần bấm F5.

### Các phương án đã cân nhắc
- **Phương án A — Server-Sent Events (SSE):** Giao thức chuẩn HTTP (`text/event-stream`) một chiều từ Server tới Client.
- **Phương án B — WebSockets (Socket.io / `@fastify/websocket`):** Giao tiếp hai chiều full-duplex trên TCP nâng cấp.
- **Phương án C — Short Polling (TanStack Query `refetchInterval`):** Client gọi API định kỳ mỗi 5–10 giây.

---

## 2. Quyết định (Decision)

Lựa chọn **Server-Sent Events (SSE)** trên NestJS Fastify làm kênh thông báo thời gian thực chính thức cho SpecTrace MVP, kết hợp thư viện `@microsoft/fetch-event-source` ở Next.js Frontend.

Kiến trúc triển khai:
- Endpoint: `GET /api/v1/projects/:projectId/events` được bảo vệ bởi `JwtAuthGuard` và `ProjectRoleGuard`.
- Dùng `@microsoft/fetch-event-source` thay vì native `EventSource` để truyền `Authorization: Bearer <accessToken>` trong HTTP header (tránh lộ JWT qua URL query string) và tự động xử lý làm mới token khi nhận `401`.
- Chỉ phát sự kiện SSE **sau khi** PostgreSQL transaction commit thành công.
- Giới hạn tối đa `5` kết nối SSE đồng thời mỗi user, gửi heartbeat `: keep-alive\n\n` mỗi `25 giây`, và dọn dẹp timer/subscriber ngay lập tức trên sự kiện `req.raw.on('close')`.

---

## 3. Hệ quả & Đánh đổi (Consequences & Trade-offs)

### Lợi ích đạt được (Positive)
1. **Phù hợp 100% mô hình dữ liệu:** Mọi thao tác ghi (Client → Server) đều đi qua RESTful API chuẩn (có Zod validation, Guards, Rate Limit, OpenAPI/logging). SSE chỉ làm đúng nhiệm vụ đẩy thông báo nhẹ (Server → Client).
2. **Thân thiện hạ tầng HTTP & Proxy:** Chạy trên HTTP/1.1 và HTTP/2 tiêu chuẩn, không cần sticky session phức tạp như Socket.io long-polling handshake, dễ cấu hình qua Nginx/Cloudflare.
3. **Tự động kết nối lại & `Last-Event-ID`:** Hỗ trợ cơ chế reconnect có sẵn và nhẹ hơn đáng kể về CPU/RAM so với Short Polling liên tục (tránh hàng trăm request rỗng mỗi phút khi không có thay đổi).

### Đánh đổi & Rủi ro cần kiểm soát (Negative / Mitigations)
1. **Giới hạn 6 kết nối đồng thời trên HTTP/1.1 của trình duyệt:** Nếu người dùng mở quá nhiều tab trên cùng domain qua HTTP/1.1, kết nối SSE có thể chiếm slot.
   - *Biện pháp giảm thiểu:* Triển khai Production qua HTTP/2 (mặc định đa luồng lên tới 100+ streams trên 1 TCP connection) và giới hạn mỗi tab chỉ mở tối đa 1 stream SSE cho Project đang active; đóng stream ngay khi rời khỏi workspace Project.
2. **Nguy cơ Memory Leak nếu không dọn dẹp stream khi client ngắt kết nối đột ngột:**
   - *Biện pháp giảm thiểu:* Bắt buộc triển khai hàm `cleanup()` idempotent trên cả `close` và `error` của Fastify raw stream, kèm unit test kiểm tra số lượng subscriber và `clearInterval` (xem `.agents/rules/05-security-and-errors.md`).
3. **Giới hạn Single-Node ở In-Memory Event Bus:** Trong MVP chạy 1 instance API, `Map<projectId, Set<SseClient>>` nằm trong RAM.
   - *Biện pháp giảm thiểu:* Service nghiệp vụ chỉ gọi qua interface `SseEventBus.emitToProject(...)`; khi cần scale nhiều replica ở Phase 2, chỉ cần cắm adapter Redis Pub/Sub vào lớp `SseEventBus` mà không đụng tới bất kỳ nghiệp vụ nào.
