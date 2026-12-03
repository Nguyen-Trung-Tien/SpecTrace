import { HttpStatus, Inject, Injectable, Optional } from "@nestjs/common";
import {
  type CreateTestCaseRequest,
  ErrorCode,
  type PaginationMeta,
  type ReqTestCaseLink,
  type TestCaseDetail,
  type TestCaseListQuery,
  type TestCaseSummary,
  type TestStep,
  type UpdateTestCaseRequest,
} from "@spectrace/shared";
import { uuidv7 } from "uuidv7";
import { AppException } from "../../common/exceptions/app.exception.js";
import { DRIZZLE_DB, type DrizzleDatabase } from "../../database/database.module.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type { RequestMeta } from "../auth/auth.service.js";
import { CountersService } from "../counters/counters.service.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { ProjectsRepository } from "../projects/projects.repository.js";
import { RequirementsRepository } from "../requirements/requirements.repository.js";
import { TestCasesRepository } from "./test-cases.repository.js";

function normalizeSteps(steps: TestStep[]): TestStep[] {
  return steps.map((step, index) => ({
    id: step.id,
    order: index + 1,
    action: step.action,
    expectedResult: step.expectedResult,
  }));
}

@Injectable()
export class TestCasesService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase,
    private readonly testCasesRepository: TestCasesRepository,
    private readonly requirementsRepository: RequirementsRepository,
    private readonly projectsRepository: ProjectsRepository,
    private readonly countersService: CountersService,
    private readonly auditLogsService: AuditLogsService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async list(
    projectId: string,
    query: TestCaseListQuery,
  ): Promise<{ items: TestCaseSummary[]; pagination: PaginationMeta }> {
    const { rows, linkCountMap, total } = await this.testCasesRepository.list(projectId, query);
    const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

    const items: TestCaseSummary[] = rows.map((row) => ({
      id: row.id,
      projectId: row.projectId,
      code: row.code,
      title: row.title,
      status: row.status,
      priority: row.priority,
      version: row.version,
      stepCount: row.steps.length,
      linkedRequirementCount: linkCountMap.get(row.id) ?? 0,
      createdBy: row.createdBy,
      updatedBy: row.updatedBy,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1 && totalPages > 0,
      },
    };
  }

  async getById(projectId: string, tcId: string): Promise<TestCaseDetail> {
    const tc = await this.testCasesRepository.findById(projectId, tcId);
    if (!tc) {
      throw new AppException(ErrorCode.TC_NOT_FOUND, HttpStatus.NOT_FOUND, "Test case not found");
    }

    const linkedRequirements = await this.testCasesRepository.findLinkedRequirements(
      projectId,
      tcId,
    );

    return {
      id: tc.id,
      projectId: tc.projectId,
      code: tc.code,
      title: tc.title,
      preconditions: tc.preconditions,
      steps: tc.steps,
      status: tc.status,
      priority: tc.priority,
      version: tc.version,
      stepCount: tc.steps.length,
      linkedRequirementCount: linkedRequirements.length,
      linkedRequirements,
      createdBy: tc.createdBy,
      updatedBy: tc.updatedBy,
      createdAt: tc.createdAt.toISOString(),
      updatedAt: tc.updatedAt.toISOString(),
    };
  }

  async create(
    projectId: string,
    userId: string,
    dto: CreateTestCaseRequest,
    meta: RequestMeta,
  ): Promise<TestCaseDetail> {
    const project = await this.projectsRepository.findActiveProjectById(projectId);
    if (!project) {
      throw new AppException(
        ErrorCode.PROJECT_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Project not found",
      );
    }

    const uniqueReqIds = [...new Set(dto.requirementIds ?? [])];
    const normalizedSteps = normalizeSteps(dto.steps);
    const tcId = uuidv7();

    await this.db.transaction(async (tx) => {
      let activeReqs: Array<{ id: string; version: number }> = [];
      if (uniqueReqIds.length > 0) {
        activeReqs = await this.testCasesRepository.findActiveRequirementsByIds(
          projectId,
          uniqueReqIds,
          tx,
        );
        if (activeReqs.length !== uniqueReqIds.length) {
          throw new AppException(
            ErrorCode.REQ_NOT_FOUND,
            HttpStatus.NOT_FOUND,
            "One or more linked requirements were not found in this project",
          );
        }
      }

      const code = await this.countersService.nextCode(tx, projectId, project.key, "TC");
      const created = await this.testCasesRepository.create(
        {
          id: tcId,
          projectId,
          code,
          title: dto.title,
          preconditions: dto.preconditions ?? null,
          steps: normalizedSteps,
          status: dto.status,
          priority: dto.priority,
          version: 1,
          createdBy: userId,
          updatedBy: userId,
        },
        tx,
      );

      if (activeReqs.length > 0) {
        await this.testCasesRepository.createLinksBatch(
          activeReqs.map((r) => ({
            projectId,
            requirementId: r.id,
            testCaseId: created.id,
            linkedReqVersion: r.version,
            linkedBy: userId,
          })),
          tx,
        );
      }

      await this.auditLogsService.record(tx, {
        projectId,
        actorId: userId,
        entityType: "TEST_CASE",
        entityId: created.id,
        entityCode: created.code,
        action: "CREATE",
        diffJson: {
          after: {
            title: created.title,
            status: created.status,
            priority: created.priority,
            stepCount: normalizedSteps.length,
          },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return this.getById(projectId, tcId);
  }

  async update(
    projectId: string,
    tcId: string,
    userId: string,
    dto: UpdateTestCaseRequest,
    meta: RequestMeta,
  ): Promise<TestCaseDetail> {
    const current = await this.testCasesRepository.findById(projectId, tcId);
    if (!current) {
      throw new AppException(ErrorCode.TC_NOT_FOUND, HttpStatus.NOT_FOUND, "Test case not found");
    }

    const nextSteps = dto.steps ? normalizeSteps(dto.steps) : current.steps;

    await this.db.transaction(async (tx) => {
      const updated = await this.testCasesRepository.updateWithOptimisticLock(
        projectId,
        tcId,
        dto.expectedVersion,
        {
          title: dto.title ?? current.title,
          preconditions:
            dto.preconditions !== undefined ? dto.preconditions : current.preconditions,
          priority: dto.priority ?? current.priority,
          status: dto.status ?? current.status,
          steps: nextSteps,
          version: current.version + 1,
          updatedBy: userId,
        },
        tx,
      );

      if (!updated) {
        const latest = await this.testCasesRepository.findById(projectId, tcId, tx);
        throw new AppException(
          ErrorCode.RESOURCE_CONFLICT,
          HttpStatus.CONFLICT,
          "Test case has been modified by another user. Please reload before saving.",
          {
            expectedVersion: dto.expectedVersion,
            currentVersion: latest?.version ?? null,
          },
        );
      }

      await this.auditLogsService.record(tx, {
        projectId,
        actorId: userId,
        entityType: "TEST_CASE",
        entityId: updated.id,
        entityCode: updated.code,
        action: dto.status && dto.status !== current.status ? "STATUS_CHANGE" : "UPDATE",
        diffJson: {
          before: { title: current.title, status: current.status, version: current.version },
          after: { title: updated.title, status: updated.status, version: updated.version },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return this.getById(projectId, tcId);
  }

  async softDelete(
    projectId: string,
    tcId: string,
    userId: string,
    meta: RequestMeta,
  ): Promise<{ id: string; deleted: true }> {
    const deleted = await this.db.transaction(async (tx) => {
      const row = await this.testCasesRepository.softDelete(projectId, tcId, userId, tx);
      if (!row) {
        throw new AppException(ErrorCode.TC_NOT_FOUND, HttpStatus.NOT_FOUND, "Test case not found");
      }

      await this.auditLogsService.record(tx, {
        projectId,
        actorId: userId,
        entityType: "TEST_CASE",
        entityId: row.id,
        entityCode: row.code,
        action: "DELETE",
        diffJson: { before: { code: row.code, title: row.title } },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return row;
    });

    return { id: deleted.id, deleted: true };
  }

  async linkRequirement(
    projectId: string,
    tcId: string,
    requirementId: string,
    userId: string,
    meta: RequestMeta,
  ): Promise<ReqTestCaseLink> {
    const tc = await this.testCasesRepository.findById(projectId, tcId);
    if (!tc) {
      throw new AppException(ErrorCode.TC_NOT_FOUND, HttpStatus.NOT_FOUND, "Test case not found");
    }

    const req = await this.requirementsRepository.findById(projectId, requirementId);
    if (!req) {
      throw new AppException(
        ErrorCode.REQ_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Requirement not found in this project",
      );
    }

    const existing = await this.testCasesRepository.findLink(projectId, tcId, requirementId);
    if (existing) {
      throw new AppException(
        ErrorCode.TC_ALREADY_LINKED,
        HttpStatus.CONFLICT,
        "Test case is already linked to this requirement",
      );
    }

    const createdLink = await this.db.transaction(async (tx) => {
      const [link] = await this.testCasesRepository.createLinksBatch(
        [
          {
            projectId,
            requirementId: req.id,
            testCaseId: tc.id,
            linkedReqVersion: req.version,
            linkedBy: userId,
          },
        ],
        tx,
      );

      if (!link) {
        throw new Error("Failed to create requirement-test case link");
      }

      await this.auditLogsService.record(tx, {
        projectId,
        actorId: userId,
        entityType: "TEST_CASE",
        entityId: tc.id,
        entityCode: tc.code,
        action: "LINK",
        diffJson: {
          after: {
            requirementId: req.id,
            requirementCode: req.code,
            linkedReqVersion: req.version,
          },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return link;
    });

    return {
      id: createdLink.id,
      projectId: createdLink.projectId,
      requirementId: createdLink.requirementId,
      testCaseId: createdLink.testCaseId,
      linkedReqVersion: createdLink.linkedReqVersion,
      linkedBy: createdLink.linkedBy,
      createdAt: createdLink.createdAt.toISOString(),
      updatedAt: createdLink.updatedAt.toISOString(),
    };
  }

  async unlinkRequirement(
    projectId: string,
    tcId: string,
    requirementId: string,
    userId: string,
    meta: RequestMeta,
  ): Promise<{ unlinked: true }> {
    await this.db.transaction(async (tx) => {
      const removed = await this.testCasesRepository.deleteLink(projectId, tcId, requirementId, tx);
      if (!removed) {
        throw new AppException(
          ErrorCode.REQ_NOT_FOUND,
          HttpStatus.NOT_FOUND,
          "Link between test case and requirement not found",
        );
      }

      await this.auditLogsService.record(tx, {
        projectId,
        actorId: userId,
        entityType: "TEST_CASE",
        entityId: tcId,
        action: "UNLINK",
        diffJson: { before: { requirementId, testCaseId: tcId } },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return { unlinked: true };
  }

  async acknowledgeReview(
    projectId: string,
    tcId: string,
    userId: string,
    meta: RequestMeta,
  ): Promise<TestCaseDetail> {
    const tc = await this.testCasesRepository.findById(projectId, tcId);
    if (!tc) {
      throw new AppException(ErrorCode.TC_NOT_FOUND, HttpStatus.NOT_FOUND, "Test case not found");
    }

    if (tc.status !== "NEEDS_REVIEW") {
      throw new AppException(
        ErrorCode.TC_NOT_NEEDS_REVIEW,
        HttpStatus.UNPROCESSABLE_ENTITY,
        "Only test cases in NEEDS_REVIEW status can be acknowledged",
      );
    }

    const reviewEvent = await this.db.transaction(async (tx) => {
      const updated = await this.testCasesRepository.acknowledgeReviewStatus(
        projectId,
        tcId,
        userId,
        tx,
      );
      if (!updated) {
        throw new AppException(
          ErrorCode.TC_NOT_NEEDS_REVIEW,
          HttpStatus.UNPROCESSABLE_ENTITY,
          "Test case is no longer in NEEDS_REVIEW status",
        );
      }

      await this.testCasesRepository.syncLinkedReqVersions(projectId, tcId, tx);

      await this.auditLogsService.record(tx, {
        projectId,
        actorId: userId,
        entityType: "TEST_CASE",
        entityId: updated.id,
        entityCode: updated.code,
        action: "STATUS_CHANGE",
        diffJson: {
          before: { status: "NEEDS_REVIEW" },
          after: { status: "READY" },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      const recipientUserIds =
        (await this.notificationsService?.notifyProjectUsersInTx(tx, {
          projectId,
          actorId: userId,
          roles: ["BA", "ADMIN"],
          type: "TEST_CASE_REVIEWED",
          title: `${updated.code} reviewed and marked READY`,
          metadata: { entityCode: updated.code },
          link: `/projects/${projectId}/test-cases?selected=${updated.id}`,
        })) ?? [];

      return { code: updated.code, recipientUserIds };
    });

    this.notificationsService?.emitProjectEventAfterCommit({
      projectId,
      type: "testcase.reviewed",
      actorId: userId,
      entityCode: reviewEvent.code,
      message: `${reviewEvent.code} reviewed and marked READY`,
      metadata: { entityCode: reviewEvent.code },
      link: `/projects/${projectId}/test-cases?selected=${tcId}`,
      recipientUserIds: reviewEvent.recipientUserIds,
    });

    return this.getById(projectId, tcId);
  }
}
