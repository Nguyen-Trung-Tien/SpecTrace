import { ErrorCode } from "@spectrace/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DrizzleDatabase } from "../../database/database.module.js";
import type { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type { ProjectsRepository } from "./projects.repository.js";
import { ProjectsService } from "./projects.service.js";

describe("ProjectsService", () => {
  let service: ProjectsService;
  let mockDb: { transaction: ReturnType<typeof vi.fn> };
  let mockRepo: {
    findActiveProjectByKey: ReturnType<typeof vi.fn>;
    createProject: ReturnType<typeof vi.fn>;
    addMember: ReturnType<typeof vi.fn>;
    findMemberById: ReturnType<typeof vi.fn>;
    countAdmins: ReturnType<typeof vi.fn>;
    updateMemberRole: ReturnType<typeof vi.fn>;
    removeMember: ReturnType<typeof vi.fn>;
  };
  let mockAudit: { record: ReturnType<typeof vi.fn> };

  const projectId = "01938b00-0000-7000-8000-000000000010";
  const adminUserId = "01938b00-0000-7000-8000-000000000001";
  const memberId = "01938b00-0000-7000-8000-000000000020";

  beforeEach(() => {
    mockDb = {
      transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };
    mockRepo = {
      findActiveProjectByKey: vi.fn(),
      createProject: vi.fn(),
      addMember: vi.fn(),
      findMemberById: vi.fn(),
      countAdmins: vi.fn(),
      updateMemberRole: vi.fn(),
      removeMember: vi.fn(),
    };
    mockAudit = {
      record: vi.fn().mockResolvedValue(undefined),
    };

    service = new ProjectsService(
      mockDb as unknown as DrizzleDatabase,
      mockRepo as unknown as ProjectsRepository,
      mockAudit as unknown as AuditLogsService,
    );
  });

  it("creates a project, assigns creator as ADMIN, and records audit log atomically", async () => {
    mockRepo.findActiveProjectByKey.mockResolvedValue(null);
    const now = new Date("2026-12-03T10:00:00.000Z");
    mockRepo.createProject.mockResolvedValue({
      id: projectId,
      key: "PAY",
      name: "Payments",
      description: null,
      createdBy: adminUserId,
      createdAt: now,
      updatedAt: now,
    });

    const created = await service.create(adminUserId, { key: "PAY", name: "Payments" }, {});
    expect(created.key).toBe("PAY");
    expect(created.myRole).toBe("ADMIN");
    expect(mockRepo.addMember).toHaveBeenCalledWith(
      expect.objectContaining({ projectId, userId: adminUserId, role: "ADMIN" }),
      expect.anything(),
    );
    expect(mockAudit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "CREATE", entityType: "PROJECT" }),
    );
  });

  it("prevents demoting the last ADMIN with 409 PROJECT_LAST_ADMIN", async () => {
    mockRepo.findMemberById.mockResolvedValue({
      id: memberId,
      projectId,
      userId: adminUserId,
      role: "ADMIN",
      fullName: "Admin",
      email: "admin@spectrace.dev",
      createdAt: new Date(),
    });
    mockRepo.countAdmins.mockResolvedValue(1);

    await expect(
      service.updateMemberRole(projectId, memberId, adminUserId, { role: "VIEWER" }, {}),
    ).rejects.toMatchObject({
      code: ErrorCode.PROJECT_LAST_ADMIN,
    });
    expect(mockRepo.updateMemberRole).not.toHaveBeenCalled();
  });

  it("prevents removing the last ADMIN with 409 PROJECT_LAST_ADMIN", async () => {
    mockRepo.findMemberById.mockResolvedValue({
      id: memberId,
      projectId,
      userId: adminUserId,
      role: "ADMIN",
      fullName: "Admin",
      email: "admin@spectrace.dev",
      createdAt: new Date(),
    });
    mockRepo.countAdmins.mockResolvedValue(1);

    await expect(service.removeMember(projectId, memberId, adminUserId, {})).rejects.toMatchObject({
      code: ErrorCode.PROJECT_LAST_ADMIN,
    });
    expect(mockRepo.removeMember).not.toHaveBeenCalled();
  });
});
