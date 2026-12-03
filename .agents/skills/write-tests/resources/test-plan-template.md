# Feature Test Plan Template

**Feature:** `<feature-name>`  
**Related FRs:** `<FR-XX>`

## 1. Unit Tests (`*.spec.ts`)
- [ ] Shared Zod schema accepts valid payloads and rejects boundary violations.
- [ ] Service throws exact `ErrorCode` constants on domain rule failures.
- [ ] No timers/listeners leaked (applicable to SSE or async schedulers).

## 2. Integration Tests (`*.e2e-spec.ts` against `TEST_DATABASE_URL`)
- [ ] Happy-path CRUD & expected envelope (`{ success: true, data, meta }`).
- [ ] RBAC matrix verified across all 5 roles (`ADMIN`, `BA`, `QA`, `DEV`, `VIEWER`).
- [ ] Cross-project IDOR rejected (`403`/`404`) when accessing or linking foreign UUIDs.
- [ ] Concurrency / Optimistic Locking / Atomic Counter verified (if applicable).
- [ ] Multi-table transaction rollback leaves zero partial state and emits zero SSE events.

## 3. E2E Tests (`Playwright`)
- [ ] End-to-end user journey passes without console errors or uncaught network `500` responses.
- [ ] `node .agents/skills/write-tests/scripts/check-test-hygiene.mjs .` passes with exit `0`.
