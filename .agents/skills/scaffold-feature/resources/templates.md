# Copy-Ready Feature Templates

Replace `<feature>`, `<Feature>`, `<ENTITY_CODE>`, and `<TABLE>` with target domain identifiers.

---

## 1. Shared Zod Schema Template (`packages/shared/src/schemas/<feature>.schema.ts`)

```ts
import { z } from "zod";

export const Create<Feature>Schema = z.object({
  title: z.string().trim().min(3).max(255),
  description: z.string().default(""),
});

export type Create<Feature>Input = z.infer<typeof Create<Feature>Schema>;
```

---

## 2. Drizzle Repository Template (`apps/api/src/modules/<feature>/<feature>.repository.ts`)

```ts
import { and, desc, eq, isNull } from "drizzle-orm";
import type { DbOrTx } from "../../db/drizzle.types";
import { <TABLE> } from "../../db/schema";

export class <Feature>Repository {
  constructor(private readonly db: DbOrTx) {}

  async findById(projectId: string, id: string, tx: DbOrTx = this.db) {
    const [row] = await tx
      .select()
      .from(<TABLE>)
      .where(and(eq(<TABLE>.id, id), eq(<TABLE>.projectId, projectId), isNull(<TABLE>.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async list(projectId: string, limit: number, offset: number, tx: DbOrTx = this.db) {
    return tx
      .select()
      .from(<TABLE>)
      .where(and(eq(<TABLE>.projectId, projectId), isNull(<TABLE>.deletedAt)))
      .orderBy(desc(<TABLE>.updatedAt))
      .limit(limit)
      .offset(offset);
  }
}
```

---

## 3. Frontend Query Key Factory (`apps/web/src/features/<feature>/hooks/query-keys.ts`)

```ts
export const <feature>Keys = {
  all: (projectId: string) => ["projects", projectId, "<feature>"] as const,
  list: (projectId: string, filters: Record<string, unknown>) =>
    [...<feature>Keys.all(projectId), "list", filters] as const,
  detail: (projectId: string, id: string) =>
    [...<feature>Keys.all(projectId), "detail", id] as const,
};
```
