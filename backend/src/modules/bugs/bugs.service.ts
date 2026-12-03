import { HttpStatus, Inject, Injectable, Optional } from "@nestjs/common";
import {
  type BugDetail,
  type BugListQuery,
  type BugSummary,
  type CreateBugFromResultRequest,
  type CreateBugRequest,
  ErrorCode,
  type PaginationMeta,
  type ProjectRole,
  type TransitionBugRequest,
  type UpdateBugRequest,
  canTransitionBug,
} from "@spectrace/shared";
import { AppException } from "../../common/exceptions/app.exception.js";
import { DRIZZLE_DB, type DrizzleDatabase } from "../../database/database.module.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { CountersService } from "../counters/counters.service.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { ProjectsRepository } from "../projects/projects.repository.js";
import { BugsRepository } from "./bugs.repository.js";

export interface BugRequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

@Injectable()
export class BugsService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase,
    private readonly bugsRepository: BugsRepository,
    private readonly projectsRepository: ProjectsRepository,
    private readonly countersService: CountersService,
    private readonly auditLogsService: AuditLogsService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async list(
    projectId: string,
    query: BugListQuery,
  ): Promise<{ items: BugSummary[]; pagination: PaginationMeta }> {
    const { items, total } = await this.bugsRepository.list(projectId, query);
    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1,
      },
    };
  }

  async getById(projectId: string, bugId: string): Promise<BugDetail> {
    const detail = await this.bugsRepository.findDetailById(projectId, bugId);
    if (!detail) {
      throw new AppException(ErrorCode.BUG_NOT_FOUND, HttpStatus.NOT_FOUND, "Bug not found");
    }
    return detail;
  }

  async create(
    projectId: string,
    actorId: string,
    input: CreateBugRequest,
    meta: BugRequestMeta,
  ): Promise<BugDetail> {
    const createdEvent = await this.db.transaction(async (tx) => {
      if (input.assigneeId) {
        const isMember = await this.bugsRepository.isProjectMember(projectId, input.assigneeId, tx);
        if (!isMember) {
          throw new AppException(
            ErrorCode.PROJECT_USER_NOT_FOUND,
            HttpStatus.NOT_FOUND,
            "Assignee is not a member of this project",
          );
        }
      }

      if (input.requirementId) {
        const validReq = await this.bugsRepository.isRequirementInProject(
          projectId,
          input.requirementId,
          tx,
        );
        if (!validReq) {
          throw new AppException(
            ErrorCode.REQ_NOT_FOUND,
            HttpStatus.NOT_FOUND,
            "Linked requirement not found in this project",
          );
        }
      }

      if (input.testCaseId) {
        const validTc = await this.bugsRepository.isTestCaseInProject(
          projectId,
          input.testCaseId,
          tx,
        );
        if (!validTc) {
          throw new AppException(
            ErrorCode.TC_NOT_FOUND,
            HttpStatus.NOT_FOUND,
            "Linked test case not found in this project",
          );
        }
      }

      const project = await this.projectsRepository.findActiveProjectById(projectId);
      if (!project) {
        throw new AppException(
          ErrorCode.PROJECT_NOT_FOUND,
          HttpStatus.NOT_FOUND,
          "Project not found",
        );
      }

      const code = await this.countersService.nextCode(tx, projectId, project.key, "BUG");
      const created = await this.bugsRepository.createBug(tx, {
        projectId,
        code,
        title: input.title,
        description: input.description,
        stepsToReproduce: input.stepsToReproduce,
        expectedResult: input.expectedResult ?? null,
        actualResult: input.actualResult ?? null,
        environment: input.environment ?? null,
        severity: input.severity,
        testResultId: null,
        testCaseId: input.testCaseId ?? null,
        requirementId: input.requirementId ?? null,
        reporterId: actorId,
        assigneeId: input.assigneeId ?? null,
      });

      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "BUG",
        entityId: created.id,
        entityCode: created.code,
        action: "CREATE",
        diffJson: {
          after: {
            title: created.title,
            severity: created.severity,
            status: created.status,
            assigneeId: created.assigneeId,
          },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      if (created.assigneeId) {
        await this.bugsRepository.insertBugAssignedNotification(tx, {
          userId: created.assigneeId,
          projectId,
          bugId: created.id,
          bugCode: created.code,
          bugTitle: created.title,
        });
      }

      const recipientUserIds =
        (await this.notificationsService?.notifyProjectUsersInTx(tx, {
          projectId,
          actorId,
          roles: ["DEV", "QA", "ADMIN"],
          explicitUserIds: created.assigneeId ? [created.assigneeId] : undefined,
          type: "BUG_CREATED",
          title: `${created.code}: ${created.title}`,
          metadata: { entityCode: created.code, title: created.title },
          link: `/projects/${projectId}/bugs?selected=${created.id}`,
        })) ?? [];

      return { id: created.id, code: created.code, title: created.title, recipientUserIds };
    });

    this.notificationsService?.emitProjectEventAfterCommit({
      projectId,
      type: "bug.created",
      actorId,
      entityCode: createdEvent.code,
      message: `New bug ${createdEvent.code}: ${createdEvent.title}`,
      metadata: { entityCode: createdEvent.code, title: createdEvent.title },
      link: `/projects/${projectId}/bugs?selected=${createdEvent.id}`,
      recipientUserIds: createdEvent.recipientUserIds,
    });

    return this.getById(projectId, createdEvent.id);
  }

  async createFromTestResult(
    projectId: string,
    resultId: string,
    actorId: string,
    input: CreateBugFromResultRequest,
    meta: BugRequestMeta,
  ): Promise<BugDetail> {
    const createdBugEvent = await this.db.transaction(async (tx) => {
      const result = await this.bugsRepository.findTestResultForBugCreation(
        projectId,
        resultId,
        tx,
      );
      if (!result) {
        throw new AppException(
          ErrorCode.TR_RESULT_NOT_FOUND,
          HttpStatus.NOT_FOUND,
          "Test result not found",
        );
      }

      if (result.status !== "FAIL") {
        throw new AppException(
          ErrorCode.BUG_SOURCE_NOT_FAILED,
          HttpStatus.UNPROCESSABLE_ENTITY,
          "1-Click bug creation is only allowed for FAIL test results",
          { currentStatus: result.status },
        );
      }

      if (input.assigneeId) {
        const isMember = await this.bugsRepository.isProjectMember(projectId, input.assigneeId, tx);
        if (!isMember) {
          throw new AppException(
            ErrorCode.PROJECT_USER_NOT_FOUND,
            HttpStatus.NOT_FOUND,
            "Assignee is not a member of this project",
          );
        }
      }

      let resolvedRequirementId: string | null = null;
      if (input.requirementId) {
        const validReq = await this.bugsRepository.isRequirementInProject(
          projectId,
          input.requirementId,
          tx,
        );
        if (!validReq) {
          throw new AppException(
            ErrorCode.REQ_NOT_FOUND,
            HttpStatus.NOT_FOUND,
            "Linked requirement not found in this project",
          );
        }
        resolvedRequirementId = input.requirementId;
      } else if (result.linkedRequirementIds.length === 1) {
        resolvedRequirementId = result.linkedRequirementIds[0] ?? null;
      }

      const steps =
        result.stepsSnapshot.length > 0 ? result.stepsSnapshot : result.testCaseSnapshot.steps;
      const stepResultById = new Map(result.stepResults.map((sr) => [sr.stepId, sr]));
      const failedStep = steps.find((s) => stepResultById.get(s.id)?.status === "FAIL");
      const failedStepResult = failedStep ? stepResultById.get(failedStep.id) : undefined;

      const defaultTitle = failedStep
        ? `[${result.testCaseSnapshot.code}] ${result.testCaseSnapshot.title} - Step ${failedStep.order} Failed`
        : `[${result.testCaseSnapshot.code}] ${result.testCaseSnapshot.title} Failed`;

      const stepsLines: string[] = [];
      if (result.testCaseSnapshot.preconditions) {
        stepsLines.push(`**Preconditions:** ${result.testCaseSnapshot.preconditions}\n`);
      }
      stepsLines.push("**Steps from Test Run Snapshot:**");
      for (const s of steps) {
        const sr = stepResultById.get(s.id);
        const statusTag = sr ? ` [${sr.status}]` : "";
        stepsLines.push(`${s.order}. ${s.action}${statusTag}`);
      }
      if (result.actualNotes) {
        stepsLines.push(`\n**Execution Notes (${result.runCode}):**\n${result.actualNotes}`);
      }

      const project = await this.projectsRepository.findActiveProjectById(projectId);
      if (!project) {
        throw new AppException(
          ErrorCode.PROJECT_NOT_FOUND,
          HttpStatus.NOT_FOUND,
          "Project not found",
        );
      }

      const code = await this.countersService.nextCode(tx, projectId, project.key, "BUG");
      const created = await this.bugsRepository.createBug(tx, {
        projectId,
        code,
        title: input.title ?? defaultTitle.slice(0, 255),
        description:
          input.description ??
          `Reported from Test Run ${result.runCode} (${result.testCaseSnapshot.code}).`,
        stepsToReproduce: input.stepsToReproduce ?? stepsLines.join("\n"),
        expectedResult:
          input.expectedResult !== undefined
            ? input.expectedResult
            : (failedStep?.expectedResult ?? null),
        actualResult:
          input.actualResult !== undefined
            ? input.actualResult
            : (failedStepResult?.actualResult ?? result.actualNotes ?? null),
        environment: input.environment !== undefined ? input.environment : result.environment,
        severity: input.severity,
        testResultId: result.id,
        testCaseId: result.testCaseId,
        requirementId: resolvedRequirementId,
        reporterId: actorId,
        assigneeId: input.assigneeId ?? null,
      });

      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "BUG",
        entityId: created.id,
        entityCode: created.code,
        action: "CREATE",
        diffJson: {
          after: {
            title: created.title,
            severity: created.severity,
            status: created.status,
            testResultId: result.id,
            testRunCode: result.runCode,
            testCaseCode: result.testCaseSnapshot.code,
          },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      if (created.assigneeId) {
        await this.bugsRepository.insertBugAssignedNotification(tx, {
          userId: created.assigneeId,
          projectId,
          bugId: created.id,
          bugCode: created.code,
          bugTitle: created.title,
        });
      }

      const recipientUserIds =
        (await this.notificationsService?.notifyProjectUsersInTx(tx, {
          projectId,
          actorId,
          roles: ["DEV", "QA", "ADMIN"],
          explicitUserIds: created.assigneeId ? [created.assigneeId] : undefined,
          type: "BUG_CREATED",
          title: `${created.code}: ${created.title}`,
          metadata: { entityCode: created.code, title: created.title },
          link: `/projects/${projectId}/bugs?selected=${created.id}`,
        })) ?? [];

      return { id: created.id, code: created.code, title: created.title, recipientUserIds };
    });

    this.notificationsService?.emitProjectEventAfterCommit({
      projectId,
      type: "bug.created",
      actorId,
      entityCode: createdBugEvent.code,
      message: `New bug ${createdBugEvent.code}: ${createdBugEvent.title}`,
      metadata: { entityCode: createdBugEvent.code, title: createdBugEvent.title },
      link: `/projects/${projectId}/bugs?selected=${createdBugEvent.id}`,
      recipientUserIds: createdBugEvent.recipientUserIds,
    });

    return this.getById(projectId, createdBugEvent.id);
  }

  async update(
    projectId: string,
    bugId: string,
    actorId: string,
    input: UpdateBugRequest,
    meta: BugRequestMeta,
  ): Promise<BugDetail> {
    const transitionEvent = await this.db.transaction(async (tx) => {
      const current = await this.bugsRepository.findById(projectId, bugId, tx);
      if (!current) {
        throw new AppException(ErrorCode.BUG_NOT_FOUND, HttpStatus.NOT_FOUND, "Bug not found");
      }

      if (current.version !== input.expectedVersion) {
        throw new AppException(
          ErrorCode.RESOURCE_CONFLICT,
          HttpStatus.CONFLICT,
          "Bug was modified by another user. Please reload before saving.",
          { expectedVersion: input.expectedVersion, currentVersion: current.version },
        );
      }

      if (input.assigneeId) {
        const isMember = await this.bugsRepository.isProjectMember(projectId, input.assigneeId, tx);
        if (!isMember) {
          throw new AppException(
            ErrorCode.PROJECT_USER_NOT_FOUND,
            HttpStatus.NOT_FOUND,
            "Assignee is not a member of this project",
          );
        }
      }

      const patch: {
        title?: string;
        description?: string;
        stepsToReproduce?: string;
        expectedResult?: string | null;
        actualResult?: string | null;
        environment?: string | null;
        severity?: BugDetail["severity"];
        assigneeId?: string | null;
      } = {};
      if (input.title !== undefined) patch.title = input.title;
      if (input.description !== undefined) patch.description = input.description;
      if (input.stepsToReproduce !== undefined) patch.stepsToReproduce = input.stepsToReproduce;
      if (input.expectedResult !== undefined) patch.expectedResult = input.expectedResult;
      if (input.actualResult !== undefined) patch.actualResult = input.actualResult;
      if (input.environment !== undefined) patch.environment = input.environment;
      if (input.severity !== undefined) patch.severity = input.severity;
      if (input.assigneeId !== undefined) patch.assigneeId = input.assigneeId;

      const updated = await this.bugsRepository.updateWithOptimisticLock(
        tx,
        projectId,
        bugId,
        input.expectedVersion,
        patch,
      );

      if (!updated) {
        throw new AppException(
          ErrorCode.RESOURCE_CONFLICT,
          HttpStatus.CONFLICT,
          "Bug was modified by another user. Please reload before saving.",
        );
      }

      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "BUG",
        entityId: bugId,
        entityCode: current.code,
        action: "UPDATE",
        diffJson: {
          before: {
            title: current.title,
            severity: current.severity,
            assigneeId: current.assigneeId,
          },
          after: patch,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      if (input.assigneeId && input.assigneeId !== current.assigneeId) {
        await this.bugsRepository.insertBugAssignedNotification(tx, {
          userId: input.assigneeId,
          projectId,
          bugId: updated.id,
          bugCode: updated.code,
          bugTitle: updated.title,
        });
      }
    });

    return this.getById(projectId, bugId);
  }

  async transition(
    projectId: string,
    bugId: string,
    actorId: string,
    actorRole: ProjectRole,
    input: TransitionBugRequest,
    meta: BugRequestMeta,
  ): Promise<BugDetail> {
    const transitionEvent = await this.db.transaction(async (tx) => {
      const current = await this.bugsRepository.findById(projectId, bugId, tx);
      if (!current) {
        throw new AppException(ErrorCode.BUG_NOT_FOUND, HttpStatus.NOT_FOUND, "Bug not found");
      }

      const { validState, validRole } = canTransitionBug(current.status, input.toStatus, actorRole);
      if (!validState) {
        throw new AppException(
          ErrorCode.BUG_INVALID_TRANSITION,
          HttpStatus.UNPROCESSABLE_ENTITY,
          `Transition from ${current.status} to ${input.toStatus} is not allowed`,
          { fromStatus: current.status, toStatus: input.toStatus },
        );
      }

      if (!validRole) {
        throw new AppException(
          ErrorCode.PROJECT_FORBIDDEN_ROLE,
          HttpStatus.FORBIDDEN,
          `Role ${actorRole} is not permitted to transition bug from ${current.status} to ${input.toStatus}`,
          { fromStatus: current.status, toStatus: input.toStatus, currentRole: actorRole },
        );
      }

      if (current.version !== input.expectedVersion) {
        throw new AppException(
          ErrorCode.RESOURCE_CONFLICT,
          HttpStatus.CONFLICT,
          "Bug was modified by another user. Please reload before transitioning.",
          { expectedVersion: input.expectedVersion, currentVersion: current.version },
        );
      }

      const isResolvedState =
        input.toStatus === "FIXED" ||
        input.toStatus === "VERIFIED" ||
        input.toStatus === "CLOSED" ||
        input.toStatus === "WONT_FIX";

      const resolvedAt = isResolvedState
        ? (current.resolvedAt ?? new Date())
        : input.toStatus === "REOPENED" || input.toStatus === "OPEN"
          ? null
          : current.resolvedAt;

      const updated = await this.bugsRepository.updateWithOptimisticLock(
        tx,
        projectId,
        bugId,
        input.expectedVersion,
        {
          status: input.toStatus,
          resolvedAt,
        },
      );

      if (!updated) {
        throw new AppException(
          ErrorCode.RESOURCE_CONFLICT,
          HttpStatus.CONFLICT,
          "Bug was modified by another user. Please reload before transitioning.",
        );
      }

      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "BUG",
        entityId: bugId,
        entityCode: current.code,
        action: "STATUS_CHANGE",
        diffJson: {
          before: { status: current.status },
          after: { status: input.toStatus, comment: input.comment ?? null },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      const explicitUsers = [current.reporterId, current.assigneeId].filter((id): id is string =>
        Boolean(id),
      );
      const targetRoles =
        input.toStatus === "FIXED"
          ? (["QA", "ADMIN"] as const)
          : input.toStatus === "REOPENED" || input.toStatus === "OPEN"
            ? (["DEV", "ADMIN"] as const)
            : (["QA", "DEV"] as const);

      const recipientUserIds =
        (await this.notificationsService?.notifyProjectUsersInTx(tx, {
          projectId,
          actorId,
          roles: [...targetRoles],
          explicitUserIds: explicitUsers,
          type: "BUG_STATUS_CHANGED",
          title: `${current.code} moved to ${input.toStatus}`,
          metadata: { entityCode: current.code, status: input.toStatus },
          link: `/projects/${projectId}/bugs?selected=${bugId}`,
        })) ?? [];

      return { code: current.code, recipientUserIds };
    });

    this.notificationsService?.emitProjectEventAfterCommit({
      projectId,
      type: "bug.status_changed",
      actorId,
      entityCode: transitionEvent.code,
      message: `${transitionEvent.code} status changed to ${input.toStatus}`,
      metadata: { entityCode: transitionEvent.code, status: input.toStatus },
      link: `/projects/${projectId}/bugs?selected=${bugId}`,
      recipientUserIds: transitionEvent.recipientUserIds,
    });

    return this.getById(projectId, bugId);
  }

  async softDelete(
    projectId: string,
    bugId: string,
    actorId: string,
    meta: BugRequestMeta,
  ): Promise<{ deleted: true; id: string }> {
    const deleted = await this.db.transaction(async (tx) => {
      const row = await this.bugsRepository.softDelete(tx, projectId, bugId);
      if (!row) {
        throw new AppException(ErrorCode.BUG_NOT_FOUND, HttpStatus.NOT_FOUND, "Bug not found");
      }

      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "BUG",
        entityId: row.id,
        entityCode: row.code,
        action: "DELETE",
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return row;
    });

    return { deleted: true, id: deleted.id };
  }
}
