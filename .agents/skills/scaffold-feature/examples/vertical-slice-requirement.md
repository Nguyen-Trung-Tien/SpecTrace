# Example: Vertical Feature Slice (`requirements`)

This annotated example illustrates how `packages/shared`, `apps/api`, and `apps/web` collaborate for a single SpecTrace feature without violating layer boundaries.

---

## 1. Shared Zod Contract (`packages/shared/src/schemas/requirements.schema.ts`)

```ts
import { z } from "zod";
import { PriorityLevelSchema, RequirementStatusSchema } from "../enums";

export const UpdateRequirementSchema = z.object({
  title: z.string().trim().min(3).max(255).optional(),
  description: z.string().min(1).optional(),
  acceptanceCriteria: z.string().nullable().optional(),
  status: RequirementStatusSchema.optional(),
  priority: PriorityLevelSchema.optional(),
  changeSummary: z.string().trim().max(500).optional(),
  expectedVersion: z.number().int().min(1),
});

export type UpdateRequirementInput = z.infer<typeof UpdateRequirementSchema>;
```

---

## 2. Scoped Drizzle Repository (`apps/api/src/modules/requirements/requirements.repository.ts`)

```ts
import { and, eq, isNull, sql } from "drizzle-orm";
import type { DbOrTx } from "../../db/drizzle.types";
import { requirements } from "../../db/schema";

export class RequirementsRepository {
  constructor(private readonly db: DbOrTx) {}

  async updateWithOptimisticLock(
    projectId: string,
    reqId: string,
    expectedVersion: number,
    patch: { title: string; description: string; updatedBy: string; bumpVersion: boolean },
    tx: DbOrTx = this.db,
  ) {
    const [updated] = await tx
      .update(requirements)
      .set({
        title: patch.title,
        description: patch.description,
        version: patch.bumpVersion ? sql`${requirements.version} + 1` : requirements.version,
        updatedBy: patch.updatedBy,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(requirements.id, reqId),
          eq(requirements.projectId, projectId),
          eq(requirements.version, expectedVersion),
          isNull(requirements.deletedAt),
        ),
      )
      .returning();

    return updated ?? null;
  }
}
```

---

## 3. Transactional Service with Post-Commit SSE (`apps/api/src/modules/requirements/requirements.service.ts`)

```ts
async updateRequirement(
  projectId: string,
  reqId: string,
  actorId: string,
  dto: UpdateRequirementInput,
) {
  const result = await this.db.transaction(async (tx) => {
    const current = await this.repo.findById(projectId, reqId, tx);
    if (!current) {
      throw new AppException(ErrorCode.REQ_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    if (current.version !== dto.expectedVersion) {
      throw new AppException(ErrorCode.REQ_VERSION_CONFLICT, HttpStatus.CONFLICT, {
        expectedVersion: dto.expectedVersion,
        currentVersion: current.version,
      });
    }

    const contentChanged =
      (dto.title !== undefined && dto.title !== current.title) ||
      (dto.description !== undefined && dto.description !== current.description);

    const updated = await this.repo.updateWithOptimisticLock(projectId, reqId, dto.expectedVersion, {
      title: dto.title ?? current.title,
      description: dto.description ?? current.description,
      updatedBy: actorId,
      bumpVersion: contentChanged,
    }, tx);

    if (!updated) {
      throw new AppException(ErrorCode.REQ_VERSION_CONFLICT, HttpStatus.CONFLICT);
    }

    let flaggedTestCaseIds: string[] = [];
    if (contentChanged) {
      await this.versionsRepo.insertSnapshot(tx, updated, actorId, dto.changeSummary);
      flaggedTestCaseIds = await this.testCasesRepo.flagLinkedNeedsReview(projectId, reqId, tx);
    }

    await this.auditLogsService.record(tx, {
      projectId,
      actorId,
      entityType: "REQUIREMENT",
      entityId: updated.id,
      entityCode: updated.code,
      action: contentChanged ? "VERSION_BUMP" : "UPDATE",
      diffJson: { flaggedTestCaseIds },
    });

    return { updated, contentChanged, flaggedTestCaseIds };
  });

  // Post-commit side effect only: rolled-back transactions never emit SSE.
  if (result.contentChanged) {
    this.sseEventBus.emitToProject(projectId, "requirement.updated_impact", {
      reqId: result.updated.id,
      reqCode: result.updated.code,
      newVersion: result.updated.version,
      flaggedCount: result.flaggedTestCaseIds.length,
    });
  }

  return result.updated;
}
```

---

## 4. Guarded Controller (`apps/api/src/modules/requirements/requirements.controller.ts`)

```ts
@Controller("projects/:projectId/requirements")
@UseGuards(JwtAuthGuard, ProjectRoleGuard)
export class RequirementsController {
  constructor(private readonly service: RequirementsService) {}

  @Patch(":reqId")
  @Roles("ADMIN", "BA")
  update(
    @Param("projectId", ParseUUIDPipe) projectId: string,
    @Param("reqId", ParseUUIDPipe) reqId: string,
    @CurrentUser("id") actorId: string,
    @Body() dto: UpdateRequirementDto,
  ) {
    return this.service.updateRequirement(projectId, reqId, actorId, dto);
  }
}
```

---

## 5. Frontend Query Keys & Mutation Invalidation (`apps/web/src/features/requirements/hooks/use-requirements.ts`)

```ts
export function useUpdateRequirement(projectId: string, reqId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateRequirementInput) =>
      requirementsApi.update(projectId, reqId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: requirementKeys.all(projectId) });
      queryClient.invalidateQueries({ queryKey: testCaseKeys.all(projectId) });
      queryClient.invalidateQueries({ queryKey: traceabilityKeys.all(projectId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all(projectId) });
    },
  });
}
```
