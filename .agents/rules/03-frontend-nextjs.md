# Rule 03 — Frontend Next.js App Router & UI Standards

**Scope:** `apps/web/**`  
**Authority:** Mandatory

---

## 1. Server Components vs Client Components

1. **Server Components by Default:** Keep pages (`page.tsx`) and layouts (`layout.tsx`) as React Server Components whenever they only handle route params, metadata, or layout shell composition.
2. **Push `"use client"` to Leaf Nodes:** Add `"use client"` only to interactive feature components requiring hooks (`useState`, `useQuery`, `useForm`), Zustand stores, `@dnd-kit/core`, Recharts, or browser events (`Ctrl+K`, SSE).
3. **No Server Secrets in Client Components:** Never reference `process.env` variables without `NEXT_PUBLIC_` prefix inside `"use client"` files.

---

## 2. Feature-Sliced Directory Convention (`src/features/`)

Every domain feature (`auth`, `projects`, `requirements`, `test-cases`, `test-runs`, `bugs`, `traceability`, `dashboard`, `audit-logs`) MUST follow this layout:

```text
src/features/<feature>/
├── api/          # Typed fetch functions using shared API client
├── components/   # Feature UI (Table, Kanban, Slide-over Drawer, Forms)
├── hooks/        # queryKeys factory + TanStack Query (useQuery / useMutation) hooks
└── types/        # Feature-specific UI view types (re-exporting @spectrace/shared types)
```

---

## 3. TanStack Query & Cache Invalidation Rules

1. **Mandatory Query Key Factory:** Every feature MUST define a deterministic `queryKeys` object in `hooks/query-keys.ts`:
   ```ts
   export const requirementKeys = {
     all: (projectId: string) => ["projects", projectId, "requirements"] as const,
     list: (projectId: string, filters: RequirementFilters) =>
       [...requirementKeys.all(projectId), "list", filters] as const,
     detail: (projectId: string, reqId: string) =>
       [...requirementKeys.all(projectId), "detail", reqId] as const,
     versions: (projectId: string, reqId: string) =>
       [...requirementKeys.detail(projectId, reqId), "versions"] as const,
   };
   ```
2. **Cross-Feature Invalidation Matrix:** Mutations MUST invalidate all affected caches:
   - Updating Requirement content → invalidate `requirementKeys.all(pid)`, `testCaseKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)`.
   - Acknowledging Test Case review → invalidate `testCaseKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)`.
   - Recording Test Result or creating Bug 1-Click → invalidate `testRunKeys.detail(pid, runId)`, `bugKeys.all(pid)`, `traceabilityKeys.all(pid)`, `dashboardKeys.all(pid)`.
3. **SSE Cache Sync:** The global project SSE listener MUST map incoming event types (`requirement.updated_impact`, `testcase.reviewed`, `bug.created`, `bug.status_changed`, `testrun.updated`) directly to `queryClient.invalidateQueries` using the matching Query Key Factory.

---

## 4. Forms, Validation & Auth Token Handling

1. **Shared Zod Validation:** Use `react-hook-form` with `zodResolver(SchemaFromShared)` importing schemas directly from `@spectrace/shared`. Never hand-write duplicate regex or min/max rules in components.
2. **Memory-Only Access Token:** Store the JWT `accessToken` in a Zustand memory store (never `localStorage`). On `401 AUTH_TOKEN_EXPIRED`, the fetch client MUST coalesce concurrent refresh calls into a single `POST /api/v1/auth/refresh` (`credentials: "include"`), update the in-memory token, and retry failed requests once.
3. **Markdown Rendering:** Render Requirement and Bug Markdown strictly through a sanitized renderer (`react-markdown` + `rehype-sanitize`). Never use `dangerouslySetInnerHTML` on unsanitized user text.

---

## 5. Styling, Design System & UX States

1. **CSS Variables Only:** Use Tailwind v4 semantic utilities mapped to CSS variables (`bg-canvas`, `bg-surface`, `border-subtle`, `text-primary`, `text-accent`). NEVER hardcode hex colors inside component JSX (except chart theme lookups reading CSS variables).
2. **Mandatory UI States:** Every data-driven component MUST explicitly render:
   - **Loading:** Row/card Skeletons matching final layout height (no full-screen blocking spinners on navigation).
   - **Empty:** Contextual message distinguishing "no items yet" vs "no filter matches" with an actionable CTA.
   - **Error:** Inline field errors from Zod, actionable error banners (`REQ_VERSION_CONFLICT` with Reload action), and Error Boundary fallback with Retry.
3. **Preserve Context:** Prefer opening the **Slide-over Drawer** for quick inspect/edit of Requirements, Test Cases, and Bugs from tables or the Traceability Matrix instead of navigating away from active filters.
