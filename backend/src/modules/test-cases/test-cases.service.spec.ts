import { ErrorCode } from "@spectrace/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DrizzleDatabase } from "../../database/database.module.js";
import type { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type { CountersService } from "../counters/counters.service.js";
import type { ProjectsRepository } from "../projects/projects.repository.js";
import type { RequirementsRepository } from "../requirements/requirements.repository.js";
import type { TestCasesRepository } from "./test-cases.repository.js";
import { TestCasesService } from "./test-cases.service.js";

describe("TestCasesService", () => {
  let service: TestCasesService;
  let mockDb: { transaction: ReturnType<typeof vi.fn> };
  let mockRepo: {
    findById: ReturnType<typeof vi.fn>;
    findLinkedRequirements: ReturnType<typeof vi.fn>;
    updateWithOptimisticLock: ReturnType<typeof vi.fn>;
    findLink: ReturnType<typeof vi.fn>;
    createLinksBatch: ReturnType<typeof vi.fn>;
    acknowledgeReviewStatus: ReturnType<typeof vi.fn>;
    syncLinkedReqVersions: ReturnType<typeof vi.fn>;
  };
  let mockReqRepo: { findById: ReturnType<typeof vi.fn> };
  let mockProjectsRepo: { findActiveProjectById: ReturnType<typeof vi.fn> };
  let mockCounters: { nextCode: ReturnType<typeof vi.fn> };
  let mockAudit: { record: ReturnType<typeof vi.fn> };

  const projectId = "01938b00-0000-7000-8000-000000000010";
  const tcId = "01938b00-0000-7000-8000-000000000030";
  const reqId = "01938b00-0000-7000-8000-000000000020";
  const userId = "01938b00-0000-7000-8000-000000000001";

  beforeEach(() => {
    mockDb = {
      transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };
    mockRepo = {
      findById: vi.fn(),
      findLinkedRequirements: vi.fn().mockResolvedValue([]),
      updateWithOptimisticLock: vi.fn(),
      findLink: vi.fn(),
      createLinksBatch: vi.fn(),
      acknowledgeReviewStatus: vi.fn(),
      syncLinkedReqVersions: vi.fn().mockResolvedValue(undefined),
    };
    mockReqRepo = { findById: vi.fn() };
    mockProjectsRepo = {
      findActiveProjectById: vi.fn().mockResolvedValue({ id: projectId, key: "SPC" }),
    };
    mockCounters = { nextCode: vi.fn().mockResolvedValue("SPC-TC-001") };
    mockAudit = { record: vi.fn().mockResolvedValue(undefined) };

    service = new TestCasesService(
      mockDb as unknown as DrizzleDatabase,
      mockRepo as unknown as TestCasesRepository,
      mockReqRepo as unknown as RequirementsRepository,
      mockProjectsRepo as unknown as ProjectsRepository,
      mockCounters as unknown as CountersService,
      mockAudit as unknown as AuditLogsService,
    );
  });

  it("throws 409 RESOURCE_CONFLICT when expectedVersion is stale on update", async () => {
    const now = new Date("2026-12-03T10:00:00.000Z");
    mockRepo.findById
      .mockResolvedValueOnce({
        id: tcId,
        projectId,
        code: "SPC-TC-001",
        title: "Verify login",
        preconditions: null,
        steps: [],
        status: "READY",
        priority: "MEDIUM",
        version: 2,
        createdBy: userId,
        updatedBy: userId,
        createdAt: now,
        updatedAt: now,
      })
      .mockResolvedValueOnce({ id: tcId, version: 2 });
    mockRepo.updateWithOptimisticLock.mockResolvedValue(null);

    await expect(
      service.update(projectId, tcId, userId, { expectedVersion: 1, title: "Stale update" }, {}),
    ).rejects.toMatchObject({
      status: 409,
      code: ErrorCode.RESOURCE_CONFLICT,
    });
  });

  it("blocks linking when requirement is not in the same project (Anti-IDOR)", async () => {
    mockRepo.findById.mockResolvedValue({ id: tcId, projectId, code: "SPC-TC-001" });
    mockReqRepo.findById.mockResolvedValue(null);

    await expect(service.linkRequirement(projectId, tcId, reqId, userId, {})).rejects.toMatchObject(
      {
        status: 404,
        code: ErrorCode.REQ_NOT_FOUND,
      },
    );
  });

  it("acknowledges review (NEEDS_REVIEW -> READY) and syncs linked_req_version", async () => {
    const now = new Date("2026-12-03T10:00:00.000Z");
    const needsReviewTc = {
      id: tcId,
      projectId,
      code: "SPC-TC-001",
      title: "Verify login",
      preconditions: null,
      steps: [],
      status: "NEEDS_REVIEW",
      priority: "HIGH",
      version: 1,
      createdBy: userId,
      updatedBy: userId,
      createdAt: now,
      updatedAt: now,
    };
    const readyTc = { ...needsReviewTc, status: "READY", version: 2 };

    mockRepo.findById.mockResolvedValueOnce(needsReviewTc).mockResolvedValueOnce(readyTc);
    mockRepo.acknowledgeReviewStatus.mockResolvedValue(readyTc);

    const result = await service.acknowledgeReview(projectId, tcId, userId, {});
    expect(result.status).toBe("READY");
    expect(mockRepo.syncLinkedReqVersions).toHaveBeenCalledWith(projectId, tcId, expect.anything());
    expect(mockAudit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "STATUS_CHANGE", entityType: "TEST_CASE" }),
    );
  });
});
