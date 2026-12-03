import { ErrorCode } from "@spectrace/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DrizzleDatabase } from "../../database/database.module.js";
import type { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type { CountersService } from "../counters/counters.service.js";
import type { ProjectsRepository } from "../projects/projects.repository.js";
import type { BugsRepository } from "./bugs.repository.js";
import { BugsService } from "./bugs.service.js";

describe("BugsService", () => {
  let service: BugsService;
  let mockDb: { transaction: ReturnType<typeof vi.fn> };
  let mockRepo: {
    list: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    findDetailById: ReturnType<typeof vi.fn>;
    isProjectMember: ReturnType<typeof vi.fn>;
    isRequirementInProject: ReturnType<typeof vi.fn>;
    isTestCaseInProject: ReturnType<typeof vi.fn>;
    findTestResultForBugCreation: ReturnType<typeof vi.fn>;
    createBug: ReturnType<typeof vi.fn>;
    updateWithOptimisticLock: ReturnType<typeof vi.fn>;
    insertBugAssignedNotification: ReturnType<typeof vi.fn>;
    softDelete: ReturnType<typeof vi.fn>;
  };
  let mockCounters: { nextCode: ReturnType<typeof vi.fn> };
  let mockProjectsRepo: { findActiveProjectById: ReturnType<typeof vi.fn> };
  let mockAudit: { record: ReturnType<typeof vi.fn> };

  const projectId = "01938b00-0000-7000-8000-000000000010";
  const bugId = "01938b00-0000-7000-8000-000000000060";
  const resultId = "01938b00-0000-7000-8000-000000000050";
  const actorId = "01938b00-0000-7000-8000-000000000001";
  const devId = "01938b00-0000-7000-8000-000000000002";
  const meta = { ipAddress: "127.0.0.1", userAgent: "vitest" };

  beforeEach(() => {
    mockDb = {
      transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };
    mockRepo = {
      list: vi.fn(),
      findById: vi.fn(),
      findDetailById: vi.fn(),
      isProjectMember: vi.fn().mockResolvedValue(true),
      isRequirementInProject: vi.fn().mockResolvedValue(true),
      isTestCaseInProject: vi.fn().mockResolvedValue(true),
      findTestResultForBugCreation: vi.fn(),
      createBug: vi.fn(),
      updateWithOptimisticLock: vi.fn(),
      insertBugAssignedNotification: vi.fn().mockResolvedValue(undefined),
      softDelete: vi.fn(),
    };
    mockProjectsRepo = {
      findActiveProjectById: vi.fn().mockResolvedValue({ id: projectId, key: "SPC" }),
    };
    mockCounters = {
      nextCode: vi.fn().mockResolvedValue("SPC-BUG-001"),
    };
    mockAudit = {
      record: vi.fn().mockResolvedValue(undefined),
    };

    service = new BugsService(
      mockDb as unknown as DrizzleDatabase,
      mockRepo as unknown as BugsRepository,
      mockProjectsRepo as unknown as ProjectsRepository,
      mockCounters as unknown as CountersService,
      mockAudit as unknown as AuditLogsService,
    );
  });

  const makeBugRow = (overrides: Record<string, unknown> = {}) => ({
    id: bugId,
    projectId,
    code: "SPC-BUG-001",
    title: "Checkout 500 error",
    description: "",
    stepsToReproduce: "1. Click pay",
    expectedResult: "200 OK",
    actualResult: "500 Error",
    environment: "staging",
    severity: "CRITICAL",
    status: "OPEN",
    version: 1,
    testResultId: null,
    testCaseId: null,
    requirementId: null,
    reporterId: actorId,
    assigneeId: null,
    resolvedAt: null,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

  it("blocks invalid state machine transitions (e.g., OPEN -> VERIFIED) with 422 BUG_INVALID_TRANSITION", async () => {
    mockRepo.findById.mockResolvedValue(makeBugRow({ status: "OPEN", version: 1 }));

    await expect(
      service.transition(
        projectId,
        bugId,
        actorId,
        "ADMIN",
        { expectedVersion: 1, toStatus: "VERIFIED" },
        meta,
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.BUG_INVALID_TRANSITION,
    });
  });

  it("blocks DEV from transitioning FIXED -> VERIFIED with 403 PROJECT_FORBIDDEN_ROLE", async () => {
    mockRepo.findById.mockResolvedValue(makeBugRow({ status: "FIXED", version: 2 }));

    await expect(
      service.transition(
        projectId,
        bugId,
        devId,
        "DEV",
        { expectedVersion: 2, toStatus: "VERIFIED" },
        meta,
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.PROJECT_FORBIDDEN_ROLE,
    });
  });

  it("blocks QA from transitioning OPEN -> IN_PROGRESS with 403 PROJECT_FORBIDDEN_ROLE", async () => {
    mockRepo.findById.mockResolvedValue(makeBugRow({ status: "OPEN", version: 1 }));

    await expect(
      service.transition(
        projectId,
        bugId,
        actorId,
        "QA",
        { expectedVersion: 1, toStatus: "IN_PROGRESS" },
        meta,
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.PROJECT_FORBIDDEN_ROLE,
    });
  });

  it("allows valid state machine flow OPEN -> IN_PROGRESS (DEV) and FIXED -> VERIFIED (QA)", async () => {
    mockRepo.findById.mockResolvedValueOnce(makeBugRow({ status: "OPEN", version: 1 }));
    mockRepo.updateWithOptimisticLock.mockResolvedValueOnce(
      makeBugRow({ status: "IN_PROGRESS", version: 2 }),
    );
    mockRepo.findDetailById.mockResolvedValueOnce({
      ...makeBugRow({ status: "IN_PROGRESS", version: 2 }),
      reporter: { id: actorId, fullName: "QA" },
      assignee: null,
      testCaseCode: null,
      testCaseTitle: null,
      testRunId: null,
      testRunCode: null,
      requirementCode: null,
      requirementTitle: null,
      resolvedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const inProgress = await service.transition(
      projectId,
      bugId,
      devId,
      "DEV",
      { expectedVersion: 1, toStatus: "IN_PROGRESS" },
      meta,
    );
    expect(inProgress.status).toBe("IN_PROGRESS");

    mockRepo.findById.mockResolvedValueOnce(makeBugRow({ status: "FIXED", version: 3 }));
    mockRepo.updateWithOptimisticLock.mockResolvedValueOnce(
      makeBugRow({ status: "VERIFIED", version: 4 }),
    );
    mockRepo.findDetailById.mockResolvedValueOnce({
      ...makeBugRow({ status: "VERIFIED", version: 4 }),
      reporter: { id: actorId, fullName: "QA" },
      assignee: null,
      testCaseCode: null,
      testCaseTitle: null,
      testRunId: null,
      testRunCode: null,
      requirementCode: null,
      requirementTitle: null,
      resolvedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const verified = await service.transition(
      projectId,
      bugId,
      actorId,
      "QA",
      { expectedVersion: 3, toStatus: "VERIFIED" },
      meta,
    );
    expect(verified.status).toBe("VERIFIED");
  });

  it("throws 409 RESOURCE_CONFLICT when expectedVersion is stale on update or transition", async () => {
    mockRepo.findById.mockResolvedValue(makeBugRow({ status: "OPEN", version: 2 }));

    await expect(
      service.update(projectId, bugId, actorId, { expectedVersion: 1, title: "Stale edit" }, meta),
    ).rejects.toMatchObject({
      code: ErrorCode.RESOURCE_CONFLICT,
    });

    await expect(
      service.transition(
        projectId,
        bugId,
        devId,
        "DEV",
        { expectedVersion: 1, toStatus: "IN_PROGRESS" },
        meta,
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.RESOURCE_CONFLICT,
    });
  });

  it("writes BUG_ASSIGNED notification when assigneeId changes on update", async () => {
    mockRepo.findById.mockResolvedValue(makeBugRow({ assigneeId: null, version: 1 }));
    mockRepo.updateWithOptimisticLock.mockResolvedValue(
      makeBugRow({ assigneeId: devId, version: 2 }),
    );
    mockRepo.findDetailById.mockResolvedValue({
      ...makeBugRow({ assigneeId: devId, version: 2 }),
      reporter: { id: actorId, fullName: "QA" },
      assignee: { id: devId, fullName: "Dev User" },
      testCaseCode: null,
      testCaseTitle: null,
      testRunId: null,
      testRunCode: null,
      requirementCode: null,
      requirementTitle: null,
      resolvedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    await service.update(
      projectId,
      bugId,
      actorId,
      { expectedVersion: 1, assigneeId: devId },
      meta,
    );

    expect(mockRepo.insertBugAssignedNotification).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userId: devId,
        projectId,
        bugId,
        bugCode: "SPC-BUG-001",
      }),
    );
  });

  it("rejects 1-click bug creation from a non-FAIL test result with 422 BUG_SOURCE_NOT_FAILED", async () => {
    mockRepo.findTestResultForBugCreation.mockResolvedValue({
      id: resultId,
      projectId,
      status: "PASS",
      linkedRequirementIds: [],
    });

    await expect(
      service.createFromTestResult(projectId, resultId, actorId, { severity: "MAJOR" }, meta),
    ).rejects.toMatchObject({
      code: ErrorCode.BUG_SOURCE_NOT_FAILED,
    });
  });
});
