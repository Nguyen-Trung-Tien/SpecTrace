import { ErrorCode } from "@spectrace/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DrizzleDatabase } from "../../database/database.module.js";
import type { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type { CountersService } from "../counters/counters.service.js";
import type { ProjectsRepository } from "../projects/projects.repository.js";
import type { RequirementsRepository } from "./requirements.repository.js";
import { RequirementsService } from "./requirements.service.js";

describe("RequirementsService", () => {
  let service: RequirementsService;
  let mockDb: { transaction: ReturnType<typeof vi.fn> };
  let mockRepo: {
    findById: ReturnType<typeof vi.fn>;
    findLinkedTestCases: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    createVersionSnapshot: ReturnType<typeof vi.fn>;
    updateWithOptimisticLock: ReturnType<typeof vi.fn>;
    flagLinkedTestCasesNeedsReview: ReturnType<typeof vi.fn>;
    findProjectQaMemberIds: ReturnType<typeof vi.fn>;
    insertNotifications: ReturnType<typeof vi.fn>;
    softDelete: ReturnType<typeof vi.fn>;
  };
  let mockProjectsRepo: { findActiveProjectById: ReturnType<typeof vi.fn> };
  let mockCounters: { nextCode: ReturnType<typeof vi.fn> };
  let mockAudit: { record: ReturnType<typeof vi.fn> };

  const projectId = "01938b00-0000-7000-8000-000000000010";
  const reqId = "01938b00-0000-7000-8000-000000000020";
  const userId = "01938b00-0000-7000-8000-000000000001";
  const qaUserId = "01938b00-0000-7000-8000-000000000002";

  beforeEach(() => {
    mockDb = {
      transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };
    mockRepo = {
      findById: vi.fn(),
      findLinkedTestCases: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      createVersionSnapshot: vi.fn().mockResolvedValue({}),
      updateWithOptimisticLock: vi.fn(),
      flagLinkedTestCasesNeedsReview: vi.fn().mockResolvedValue([]),
      findProjectQaMemberIds: vi.fn().mockResolvedValue([qaUserId]),
      insertNotifications: vi.fn().mockResolvedValue(undefined),
      softDelete: vi.fn(),
    };
    mockProjectsRepo = {
      findActiveProjectById: vi.fn().mockResolvedValue({ id: projectId, key: "SPC" }),
    };
    mockCounters = {
      nextCode: vi.fn().mockResolvedValue("SPC-REQ-001"),
    };
    mockAudit = {
      record: vi.fn().mockResolvedValue(undefined),
    };

    service = new RequirementsService(
      mockDb as unknown as DrizzleDatabase,
      mockRepo as unknown as RequirementsRepository,
      mockProjectsRepo as unknown as ProjectsRepository,
      mockCounters as unknown as CountersService,
      mockAudit as unknown as AuditLogsService,
    );
  });

  it("creates a requirement with atomic code and v1 snapshot", async () => {
    const now = new Date("2026-12-03T10:00:00.000Z");
    mockRepo.create.mockResolvedValue({
      id: reqId,
      projectId,
      code: "SPC-REQ-001",
      title: "User Login",
      description: "Must authenticate via JWT",
      acceptanceCriteria: null,
      status: "DRAFT",
      priority: "HIGH",
      version: 1,
      createdBy: userId,
      updatedBy: userId,
      createdAt: now,
      updatedAt: now,
    });

    const created = await service.create(
      projectId,
      userId,
      {
        title: "User Login",
        description: "Must authenticate via JWT",
        priority: "HIGH",
        status: "DRAFT",
      },
      {},
    );

    expect(created.code).toBe("SPC-REQ-001");
    expect(created.version).toBe(1);
    expect(mockRepo.createVersionSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ versionNumber: 1, title: "User Login" }),
      expect.anything(),
    );
    expect(mockAudit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "CREATE", entityType: "REQUIREMENT" }),
    );
  });

  it("throws 409 REQ_VERSION_CONFLICT when expectedVersion does not match", async () => {
    const now = new Date("2026-12-03T10:00:00.000Z");
    mockRepo.findById
      .mockResolvedValueOnce({
        id: reqId,
        projectId,
        code: "SPC-REQ-001",
        title: "Old",
        description: "Old desc",
        acceptanceCriteria: null,
        status: "DRAFT",
        priority: "MEDIUM",
        version: 2,
        createdBy: userId,
        updatedBy: userId,
        createdAt: now,
        updatedAt: now,
      })
      .mockResolvedValueOnce({
        id: reqId,
        version: 3,
      });
    mockRepo.updateWithOptimisticLock.mockResolvedValue(null);

    await expect(
      service.update(projectId, reqId, userId, { expectedVersion: 1, title: "Stale update" }, {}),
    ).rejects.toMatchObject({
      status: 409,
      code: ErrorCode.REQ_VERSION_CONFLICT,
    });
  });

  it("bumps version, snapshots, flags linked test cases NEEDS_REVIEW, audits, and notifies QA", async () => {
    const now = new Date("2026-12-03T10:00:00.000Z");
    const current = {
      id: reqId,
      projectId,
      code: "SPC-REQ-001",
      title: "Login Flow",
      description: "v1 description",
      acceptanceCriteria: null,
      status: "APPROVED",
      priority: "HIGH",
      version: 1,
      createdBy: userId,
      updatedBy: userId,
      createdAt: now,
      updatedAt: now,
    };
    const updated = { ...current, description: "v2 description", version: 2 };

    mockRepo.findById.mockResolvedValueOnce(current).mockResolvedValueOnce(updated);
    mockRepo.updateWithOptimisticLock.mockResolvedValue(updated);
    mockRepo.flagLinkedTestCasesNeedsReview.mockResolvedValue([
      { id: "01938b00-0000-7000-8000-000000000099", code: "SPC-TC-001" },
    ]);

    const result = await service.update(
      projectId,
      reqId,
      userId,
      { expectedVersion: 1, description: "v2 description" },
      {},
    );

    expect(result.version).toBe(2);
    expect(mockRepo.createVersionSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ versionNumber: 2, description: "v2 description" }),
      expect.anything(),
    );
    expect(mockRepo.flagLinkedTestCasesNeedsReview).toHaveBeenCalledWith(
      projectId,
      reqId,
      userId,
      expect.anything(),
    );
    expect(mockAudit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "FLAG_NEEDS_REVIEW" }),
    );
    expect(mockRepo.insertNotifications).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          userId: qaUserId,
          type: "IMPACT_NEEDS_REVIEW",
        }),
      ],
      expect.anything(),
    );
  });

  it("does not bump version or flag test cases on metadata-only update", async () => {
    const now = new Date("2026-12-03T10:00:00.000Z");
    const current = {
      id: reqId,
      projectId,
      code: "SPC-REQ-001",
      title: "Login Flow",
      description: "v1 description",
      acceptanceCriteria: null,
      status: "DRAFT",
      priority: "MEDIUM",
      version: 1,
      createdBy: userId,
      updatedBy: userId,
      createdAt: now,
      updatedAt: now,
    };
    const updated = { ...current, priority: "CRITICAL" };

    mockRepo.findById.mockResolvedValueOnce(current).mockResolvedValueOnce(updated);
    mockRepo.updateWithOptimisticLock.mockResolvedValue(updated);

    const result = await service.update(
      projectId,
      reqId,
      userId,
      { expectedVersion: 1, priority: "CRITICAL" },
      {},
    );

    expect(result.version).toBe(1);
    expect(mockRepo.createVersionSnapshot).not.toHaveBeenCalled();
    expect(mockRepo.flagLinkedTestCasesNeedsReview).not.toHaveBeenCalled();
    expect(mockRepo.insertNotifications).not.toHaveBeenCalled();
  });
});
