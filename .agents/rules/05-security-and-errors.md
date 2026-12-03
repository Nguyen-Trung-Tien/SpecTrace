# Rule 05 — Security, Error Handling & SSE Lifecycle

**Scope:** Entire repository (`backend/`, `frontend/`, `packages/shared`)  
**Authority:** Mandatory

---

## 1. Centralized Error Handling

1. **Standardized Error Codes Only:** Throw domain errors using `AppException(ErrorCode.<CODE>, HttpStatus.<STATUS>, details?)` where `ErrorCode` is imported from `@spectrace/shared`.
2. **Global Exception Filter:** All unhandled exceptions, Zod validation errors, and `AppException` instances MUST pass through `GlobalExceptionFilter` to emit:
   ```json
   {
     "success": false,
     "error": { "code": "...", "message": "...", "details": {} },
     "meta": { "requestId": "...", "timestamp": "..." }
   }
   ```
3. **No Internal Leakage:** In `production`, `500 COMMON_INTERNAL_ERROR` responses MUST hide stack traces, SQL queries, and table/constraint names from the client while logging full error context internally via Pino.

---

## 2. Authentication, Rate Limiting & XSS Prevention

1. **Password & Token Security:**
   - Hash passwords with `argon2.argon2id` (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 4`).
   - Store Refresh Tokens ONLY as `SHA-256` hex digests in `refresh_tokens.token_hash`.
   - Set Refresh Token cookie as `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth`, `Secure` when `COOKIE_SECURE=true`.
   - Enforce Refresh Token Reuse Detection: if a revoked token is presented, revoke the entire `family_id` and return `401 AUTH_TOKEN_REUSED`.
2. **Rate Limiting (`@nestjs/throttler`):**
   - Apply global default throttle (`100 req / 60s` per IP).
   - Apply strict override (`10 req / 60s` per IP) on `/api/v1/auth/login`, `/api/v1/auth/register`, and `/api/v1/auth/refresh`.
3. **Markdown XSS Sanitization:**
   - Strip dangerous HTML tags (`<script>`, `<iframe>`, `<object>`, `<embed>`), inline event handlers (`onload=`, `onerror=`), and `javascript:` / `data:text/html` links from Markdown inputs and renders.
   - Frontend MUST render Markdown through `react-markdown` + `rehype-sanitize` with a strict allowlist schema.
4. **CSV Formula Injection Prevention:**
   - Before writing any cell to CSV export (`/traceability/export`), prefix values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote (`'`).
5. **Log Redaction & Request Tracing:**
   - Configure `nestjs-pino` `redact` to mask `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, `*.password`, `*.passwordHash`, `*.accessToken`, `*.refreshToken`, and `*.tokenHash`.
   - Generate/propagate `x-request-id` via `nestjs-pino` in every log entry and response header.
6. **CORS Hardening & Refresh Mutex:**
   - Configure CORS with `credentials: true` and explicit origins from `CORS_ORIGINS` (forbid `*`).
   - Enforce the singleton `refreshPromise` mutex in `frontend/src/lib/api-client.ts` on `401` to prevent concurrent refresh calls from triggering `AUTH_TOKEN_REUSED`.

---

## 3. SSE Connection Lifecycle & Memory Leak Prevention

Every SSE endpoint (`GET /api/v1/projects/:projectId/events`) MUST obey these strict rules:

1. **Header-Based Auth Only:** Read JWT from `Authorization: Bearer <token>` header (via `@microsoft/fetch-event-source` on the client). NEVER accept JWT in URL query params (`?token=...`).
2. **Per-User Connection Cap:** Reject or close connections exceeding `5` concurrent active SSE streams per `userId` (`429 SSE_CONNECTION_LIMIT`).
3. **Mandatory Heartbeat:** Write `: keep-alive\n\n` every `25,000ms` to prevent idle proxy timeouts.
4. **Idempotent Cleanup on Disconnect:** Register listeners on BOTH `req.raw.on("close", cleanup)` and `reply.raw.on("error", cleanup)`:
   - Guard `cleanup()` with a boolean `let isCleanedUp = false` so it executes at most once.
   - Immediately run `clearInterval(heartbeatTimer)`.
   - Remove the client from `Map<projectId, Set<SseClient>>` and delete the `projectId` key when `Set.size === 0`.
   - Decrement the active connection count for `userId`.
5. **Safe Stream Writes:** Before calling `client.write(...)` during broadcast, verify `!reply.raw.writableEnded && !reply.raw.destroyed`. If invalid, invoke `cleanup()` instead of writing.
6. **Graceful Shutdown:** Enable `app.enableShutdownHooks()` with `pg.Pool` timeouts; on NestJS `onModuleDestroy()`, clear all heartbeats and close all active SSE streams and DB pools cleanly.
