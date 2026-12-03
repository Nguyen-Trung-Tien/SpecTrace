import { ErrorCode } from "@spectrace/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DrizzleDatabase } from "../../database/database.module.js";
import type { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type { CountersService } from "../counters/counters.service.js";
import type { ProjectsRepository } from "../projects/projects.repository.js";
import type { TestRunsRepository } from "./test-runs.repository.js";
import { TestRunsService } from "./test-runs.service.js";

describe("TestRunsService", () => {
  let service: TestRunsService;
  let mockDb: { transaction: ReturnType<typeof vi.fn> };
  let mockRepo: {
    list: ReturnType<typeof vi.fn>;
    findValidTestCasesForRun: ReturnType<typeof vi.fn>;
    createWithResults: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    findDetailById: ReturnType<typeof vi.fn>;
    updateRun: ReturnType<typeof vi.fn>;
    softDelete: ReturnType<typeof vi.fn>;
    findResultById: ReturnType<typeof vi.fn>;
    updateResult: ReturnType<typeof vi.fn>;
  };
  let mockCounters: { nextCode: ReturnType<typeof vi.fn> };
  let mockProjectsRepo: { findActiveProjectById: ReturnType<typeof vi.fn> };
  let mockAudit: { record: ReturnType<typeof vi.fn> };

  const projectId = "01938b00-0000-7000-8000-000000000010";
  const runId = "01938b00-0000-7000-8000-000000000040";
  const resultId = "01938b00-0000-7000-8000-000000000050";
  const tcId = "01938b00-0000-7000-8000-000000000030";
  const stepId = "01938b00-0000-7000-8000-000000000099";
  const userId = "01938b00-0000-7000-8000-000000000001";
  const meta = { ipAddress: "127.0.0.1", userAgent: "vitest" };

  beforeEach(() => {
    mockDb = {
      transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };
    mockRepo = {
      list: vi.fn(),
      findValidTestCasesForRun: vi.fn(),
      createWithResults: vi.fn(),
      findById: vi.fn(),
      findDetailById: vi.fn(),
      updateRun: vi.fn(),
      softDelete: vi.fn(),
      findResultById: vi.fn(),
      updateResult: vi.fn(),
    };
    mockProjectsRepo = {
      findActiveProjectById: vi.fn().mockResolvedValue({ id: projectId, key: "SPC" }),
    };
    mockCounters = {
      nextCode: vi.fn().mockResolvedValue("SPC-TR-001"),
    };
    mockAudit = {
      record: vi.fn().mockResolvedValue(undefined),
    };

    service = new TestRunsService(
      mockDb as unknown as DrizzleDatabase,
      mockRepo as unknown as TestRunsRepository,
      mockProjectsRepo as unknown as ProjectsRepository,
      mockCounters as unknown as CountersService,
      mockAudit as unknown as AuditLogsService,
    );
  });

  it("freezes testCaseSnapshot when creating a Test Run", async () => {
    const frozenStep = {
      id: stepId,
      order: 1,
      action: "Click login",
      expectedResult: "Redirect to dashboard",
    };

    mockRepo.findValidTestCasesForRun.mockResolvedValue([
      {
        id: tcId,
        code: "SPC-TC-001",
        title: "Login test",
        preconditions: "User exists",
        steps: [frozenStep],
      },
    ]);
    mockRepo.createWithResults.mockResolvedValue({
      id: runId,
      code: "SPC-TR-001",
      name: "Sprint 1 Regression",
      environment: "staging",
    });
    mockRepo.findDetailById.mockResolvedValue({
      id: runId,
      projectId,
      code: "SPC-TR-001",
      name: "Sprint 1 Regression",
      description: null,
      status: "PLANNED",
      environment: "staging",
      createdBy: { id: userId, fullName: "QA User" },
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      counts: { total: 1, untested: 1, pass: 0, fail: 0, blocked: 0, skipped: 0 },
      results: [],
    });

    const created = await service.create(
      projectId,
      userId,
      {
        name: "Sprint 1 Regression",
        environment: "staging",
        testCaseIds: [tcId],
      },
      meta,
    );

    expect(created.code).toBe("SPC-TR-001");
    expect(mockCounters.nextCode).toHaveBeenCalledWith(expect.anything(), projectId, "SPC", "TR");
    expect(mockRepo.createWithResults).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        code: "SPC-TR-001",
        snapshots: [
          {
            testCaseId: tcId,
            snapshot: {
              code: "SPC-TC-001",
              title: "Login test",
              preconditions: "User exists",
              steps: [frozenStep],
            },
          },
        ],
      }),
    );
  });

  it("rejects creating a Test Run when any selected test case is invalid or deprecated", async () => {
    mockRepo.findValidTestCasesForRun.mockResolvedValue([]);

    await expect(
      service.create(
        projectId,
        userId,
        {
          name: "Invalid Run",
          testCaseIds: [tcId],
        },
        meta,
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.TR_NO_VALID_TEST_CASES,
    });
  });

  it("freezes stepsSnapshot, sets executedBy & executedAt, and transitions PLANNED run to IN_PROGRESS", async () => {
    const frozenSteps = [
      {
        id: stepId,
        order: 1,
        action: "Submit checkout",
        expectedResult: "Order confirmed",
      },
    ];

    mockRepo.findResultById.mockResolvedValue({
      id: resultId,
      projectId,
      testRunId: runId,
      testCaseId: tcId,
      testCaseSnapshot: {
        code: "SPC-TC-001",
        title: "Checkout",
        preconditions: null,
        steps: frozenSteps,
      },
      stepsSnapshot: [],
      status: "UNTESTED",
      stepResults: [],
      actualNotes: null,
      environment: "staging",
      executedBy: null,
      executedAt: null,
      runStatus: "PLANNED",
      runCode: "SPC-TR-001",
      runStartedAt: null,
    });

    mockRepo.findDetailById.mockResolvedValue({
      id: runId,
      projectId,
      code: "SPC-TR-001",
      name: "Sprint 1",
      description: null,
      status: "IN_PROGRESS",
      environment: "staging",
      createdBy: { id: userId, fullName: "QA User" },
      startedAt: new Date().toISOString(),
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      counts: { total: 1, untested: 0, pass: 0, fail: 1, blocked: 0, skipped: 0 },
      results: [
        {
          id: resultId,
          projectId,
          testRunId: runId,
          testCaseId: tcId,
          testCaseSnapshot: {
            code: "SPC-TC-001",
            title: "Checkout",
            preconditions: null,
            steps: frozenSteps,
          },
          stepsSnapshot: frozenSteps,
          status: "FAIL",
          stepResults: [{ stepId, status: "FAIL", actualResult: "HTTP 500" }],
          actualNotes: "HTTP 500 on checkout",
          environment: "staging",
          executedBy: { id: userId, fullName: "QA User" },
          executedAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          linkedBugs: [],
        },
      ],
    });

    const result = await service.recordResult(
      projectId,
      resultId,
      userId,
      {
        status: "FAIL",
        stepResults: [{ stepId, status: "FAIL", actualResult: "HTTP 500" }],
        actualNotes: "HTTP 500 on checkout",
      },
      meta,
    );

    expect(mockRepo.updateRun).toHaveBeenCalledWith(
      expect.anything(),
      projectId,
      runId,
      expect.objectContaining({
        status: "IN_PROGRESS",
        startedAt: expect.any(Date),
      }),
    );

    expect(mockRepo.updateResult).toHaveBeenCalledWith(
      expect.anything(),
      projectId,
      resultId,
      expect.objectContaining({
        status: "FAIL",
        stepsSnapshot: frozenSteps,
        executedBy: userId,
        executedAt: expect.any(Date),
        actualNotes: "HTTP 500 on checkout",
      }),
    );

    expect(result.stepsSnapshot).toEqual(frozenSteps);
    expect(mockAudit.record).toHaveBeenCalledTimes(1);
  });

  it("blocks recording results on a COMPLETED or ABORTED test run with 409 TR_ALREADY_CLOSED", async () => {
    mockRepo.findResultById.mockResolvedValue({
      id: resultId,
      projectId,
      testRunId: runId,
      testCaseId: tcId,
      testCaseSnapshot: {
        code: "SPC-TC-001",
        title: "Checkout",
        preconditions: null,
        steps: [],
      },
      stepsSnapshot: [],
      status: "PASS",
      stepResults: [],
      actualNotes: null,
      environment: "staging",
      executedBy: userId,
      executedAt: new Date(),
      runStatus: "COMPLETED",
      runCode: "SPC-TR-001",
      runStartedAt: new Date(),
    });

    await expect(
      service.recordResult(projectId, resultId, userId, { status: "FAIL", stepResults: [] }, meta),
    ).rejects.toMatchObject({
      code: ErrorCode.TR_ALREADY_CLOSED,
    });
  });
});
