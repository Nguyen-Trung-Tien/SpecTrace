# Code Review Sign-Off Report Template

**Target Scope:** `<PR / Feature / Files Reviewed>`  
**Static Audit (`static-audit.mjs`):** `PASS | FAIL` (`P0: <n>`, `P1: <n>`)

## 7-Class Audit Summary

| Silent Failure Class | Status | Notes / Evidence |
| :--- | :---: | :--- |
| 1. IDOR & Cross-Tenant Access | PASS / FAIL | |
| 2. Race Conditions & Counters | PASS / FAIL | |
| 3. Partial Updates & Post-Commit SSE | PASS / FAIL | |
| 4. N+1 Queries & Aggregates | PASS / FAIL | |
| 5. Stale Cache & Optimistic Rollback | PASS / FAIL | |
| 6. Timezone (UTC) & Secret Redaction | PASS / FAIL | |
| 7. SSE Resource & Memory Leaks | PASS / FAIL | |

## Findings

- `[P0|P1|P2]` `path/to/file.ts:line` — Description and required fix.

## Decision

- **Verdict:** `APPROVED` | `CHANGES_REQUIRED`
- **Verification Commands Run:** `pnpm typecheck`, `pnpm lint`, `pnpm test`
