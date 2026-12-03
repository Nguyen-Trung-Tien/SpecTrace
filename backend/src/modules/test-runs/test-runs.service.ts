import { HttpStatus, Inject, Injectable, Optional } from "@nestjs/common";
import {
  type CompleteTestRunRequest,
  type CreateTestRunRequest,
  ErrorCode,
  type PaginationMeta,
  type RecordTestResultRequest,
  type TestResultItem,
  type TestRunDetail,
  type TestRunListQuery,
  type TestRunSummary,
  type UpdateTestRunRequest,
} from "@spectrace/shared";
import { AppException } from "../../common/exceptions/app.exception.js";
import { DRIZZLE_DB, type DrizzleDatabase } from "../../database/database.module.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { CountersService } from "../counters/counters.service.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { ProjectsRepository } from "../projects/projects.repository.js";
import { TestRunsRepository } from "./test-runs.repository.js";

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

@Injectable()
export class TestRunsService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase,
    private readonly testRunsRepository: TestRunsRepository,
    private readonly projectsRepository: ProjectsRepository,
    private readonly countersService: CountersService,
    private readonly auditLogsService: AuditLogsService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async list(
    projectId: string,
    query: TestRunListQuery,
  ): Promise<{ items: TestRunSummary[]; pagination: PaginationMeta }> {
    const { items, total } = await this.testRunsRepository.list(projectId, query);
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

  async create(
    projectId: string,
    actorId: string,
    input: CreateTestRunRequest,
    meta: RequestMeta,
  ): Promise<TestRunDetail> {
    const uniqueIds = [...new Set(input.testCaseIds)];
    if (uniqueIds.length === 0) {
      throw new AppException(
        ErrorCode.TR_NO_VALID_TEST_CASES,
        HttpStatus.UNPROCESSABLE_ENTITY,
        "Select at least one active, non-deprecated test case",
      );
    }

    const runId = await this.db.transaction(async (tx) => {
      const validCases = await this.testRunsRepository.findValidTestCasesForRun(
        projectId,
        uniqueIds,
        tx,
      );

      if (validCases.length !== uniqueIds.length) {
        throw new AppException(
          ErrorCode.TR_NO_VALID_TEST_CASES,
          HttpStatus.UNPROCESSABLE_ENTITY,
          "One or more selected test cases are invalid, deleted, deprecated, or belong to another project",
          {
            requestedCount: uniqueIds.length,
            validCount: validCases.length,
          },
        );
      }

      const caseById = new Map(validCases.map((tc) => [tc.id, tc]));
      const orderedSnapshots = uniqueIds.map((id) => {
        const tc = caseById.get(id);
        if (!tc) {
          throw new AppException(
            ErrorCode.TR_NO_VALID_TEST_CASES,
            HttpStatus.UNPROCESSABLE_ENTITY,
            "Invalid test case selection",
          );
        }
        return {
          testCaseId: tc.id,
          snapshot: {
            code: tc.code,
            title: tc.title,
            preconditions: tc.preconditions,
            steps: tc.steps.map((s) => ({ ...s })),
          },
        };
      });

      const project = await this.projectsRepository.findActiveProjectById(projectId);
      if (!project) {
        throw new AppException(
          ErrorCode.PROJECT_NOT_FOUND,
          HttpStatus.NOT_FOUND,
          "Project not found",
        );
      }

      const code = await this.countersService.nextCode(tx, projectId, project.key, "TR");
      const created = await this.testRunsRepository.createWithResults(tx, {
        projectId,
        code,
        name: input.name,
        description: input.description ?? null,
        environment: input.environment ?? null,
        createdBy: actorId,
        snapshots: orderedSnapshots,
      });

      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "TEST_RUN",
        entityId: created.id,
        entityCode: created.code,
        action: "CREATE",
        diffJson: {
          after: {
            name: created.name,
            environment: created.environment,
            testCaseCount: orderedSnapshots.length,
          },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return created.id;
    });

    return this.getById(projectId, runId);
  }

  async getById(projectId: string, runId: string): Promise<TestRunDetail> {
    const detail = await this.testRunsRepository.findDetailById(projectId, runId);
    if (!detail) {
      throw new AppException(ErrorCode.TR_NOT_FOUND, HttpStatus.NOT_FOUND, "Test run not found");
    }
    return detail;
  }

  async update(
    projectId: string,
    runId: string,
    actorId: string,
    input: UpdateTestRunRequest,
    meta: RequestMeta,
  ): Promise<TestRunDetail> {
    await this.db.transaction(async (tx) => {
      const current = await this.testRunsRepository.findById(projectId, runId, tx);
      if (!current) {
        throw new AppException(ErrorCode.TR_NOT_FOUND, HttpStatus.NOT_FOUND, "Test run not found");
      }

      if (current.status === "COMPLETED" || current.status === "ABORTED") {
        throw new AppException(
          ErrorCode.TR_ALREADY_CLOSED,
          HttpStatus.CONFLICT,
          `Test run ${current.code} is already ${current.status} and cannot be modified`,
        );
      }

      const patch: {
        name?: string;
        description?: string | null;
        environment?: string | null;
      } = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.description !== undefined) patch.description = input.description;
      if (input.environment !== undefined) patch.environment = input.environment;

      await this.testRunsRepository.updateRun(tx, projectId, runId, patch);

      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "TEST_RUN",
        entityId: runId,
        entityCode: current.code,
        action: "UPDATE",
        diffJson: {
          before: {
            name: current.name,
            description: current.description,
            environment: current.environment,
          },
          after: patch,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return this.getById(projectId, runId);
  }

  async complete(
    projectId: string,
    runId: string,
    actorId: string,
    input: CompleteTestRunRequest,
    meta: RequestMeta,
  ): Promise<TestRunDetail> {
    const completedEvent = await this.db.transaction(async (tx) => {
      const current = await this.testRunsRepository.findById(projectId, runId, tx);
      if (!current) {
        throw new AppException(ErrorCode.TR_NOT_FOUND, HttpStatus.NOT_FOUND, "Test run not found");
      }

      if (current.status === "COMPLETED" || current.status === "ABORTED") {
        throw new AppException(
          ErrorCode.TR_ALREADY_CLOSED,
          HttpStatus.CONFLICT,
          `Test run ${current.code} is already ${current.status}`,
        );
      }

      const now = new Date();
      await this.testRunsRepository.updateRun(tx, projectId, runId, {
        status: input.status,
        startedAt: current.startedAt ?? now,
        completedAt: now,
      });

      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "TEST_RUN",
        entityId: runId,
        entityCode: current.code,
        action: "STATUS_CHANGE",
        diffJson: {
          before: { status: current.status },
          after: { status: input.status },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      const recipientUserIds =
        (await this.notificationsService?.notifyProjectUsersInTx(tx, {
          projectId,
          actorId,
          roles: ["BA", "QA", "ADMIN"],
          type: "TEST_RUN_COMPLETED",
          title: `${current.code} (${current.name}) marked ${input.status}`,
          metadata: { entityCode: current.code, name: current.name, status: input.status },
          link: `/projects/${projectId}/test-runs/${runId}`,
        })) ?? [];

      return { code: current.code, recipientUserIds };
    });

    this.notificationsService?.emitProjectEventAfterCommit({
      projectId,
      type: "testrun.updated",
      actorId,
      entityCode: completedEvent.code,
      message: `${completedEvent.code} marked ${input.status}`,
      metadata: { entityCode: completedEvent.code, status: input.status },
      link: `/projects/${projectId}/test-runs/${runId}`,
      recipientUserIds: completedEvent.recipientUserIds,
    });

    return this.getById(projectId, runId);
  }

  async softDelete(
    projectId: string,
    runId: string,
    actorId: string,
    meta: RequestMeta,
  ): Promise<{ deleted: true; id: string }> {
    const deleted = await this.db.transaction(async (tx) => {
      const row = await this.testRunsRepository.softDelete(tx, projectId, runId);
      if (!row) {
        throw new AppException(ErrorCode.TR_NOT_FOUND, HttpStatus.NOT_FOUND, "Test run not found");
      }

      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "TEST_RUN",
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

  async recordResult(
    projectId: string,
    resultId: string,
    actorId: string,
    input: RecordTestResultRequest,
    meta: RequestMeta,
  ): Promise<TestResultItem> {
    const { testRunId: runId, runCode } = await this.db.transaction(async (tx) => {
      const current = await this.testRunsRepository.findResultById(projectId, resultId, tx);
      if (!current) {
        throw new AppException(
          ErrorCode.TR_RESULT_NOT_FOUND,
          HttpStatus.NOT_FOUND,
          "Test result not found",
        );
      }

      if (current.runStatus === "COMPLETED" || current.runStatus === "ABORTED") {
        throw new AppException(
          ErrorCode.TR_ALREADY_CLOSED,
          HttpStatus.CONFLICT,
          `Test run ${current.runCode} is ${current.runStatus} and locked for edits`,
        );
      }

      const now = new Date();
      if (current.runStatus === "PLANNED") {
        await this.testRunsRepository.updateRun(tx, projectId, current.testRunId, {
          status: "IN_PROGRESS",
          startedAt: current.runStartedAt ?? now,
        });
      }

      const frozenStepsSnapshot = current.testCaseSnapshot.steps.map((step) => ({
        id: step.id,
        order: step.order,
        action: step.action,
        expectedResult: step.expectedResult,
      }));

      await this.testRunsRepository.updateResult(tx, projectId, resultId, {
        status: input.status,
        stepResults: input.stepResults,
        stepsSnapshot: frozenStepsSnapshot,
        actualNotes: input.actualNotes ?? null,
        environment: input.environment !== undefined ? input.environment : current.environment,
        executedBy: actorId,
        executedAt: now,
      });

      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "TEST_RESULT",
        entityId: resultId,
        entityCode: current.testCaseSnapshot.code,
        action: "UPDATE",
        diffJson: {
          before: { status: current.status },
          after: {
            status: input.status,
            testRunId: current.testRunId,
            testRunCode: current.runCode,
          },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return { testRunId: current.testRunId, runCode: current.runCode };
    });

    this.notificationsService?.emitProjectEventAfterCommit({
      projectId,
      type: "testrun.updated",
      actorId,
      entityCode: runCode,
      message: `${runCode} test result updated to ${input.status}`,
      metadata: { entityCode: runCode, resultStatus: input.status },
      link: `/projects/${projectId}/test-runs/${runId}`,
      recipientUserIds: [],
    });

    const detail = await this.getById(projectId, runId);
    const updatedItem = detail.results.find((r) => r.id === resultId);
    if (!updatedItem) {
      throw new AppException(
        ErrorCode.TR_RESULT_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Test result not found",
      );
    }
    return updatedItem;
  }
}
