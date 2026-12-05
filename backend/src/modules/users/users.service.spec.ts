import { ErrorCode } from "@spectrace/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DrizzleDatabase } from "../../database/database.module.js";
import type { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type { UsersRepository } from "./users.repository.js";
import { UsersService } from "./users.service.js";

describe("UsersService", () => {
  let service: UsersService;
  let mockDb: { transaction: ReturnType<typeof vi.fn> };
  let mockRepo: {
    hasAnyAdminRole: ReturnType<typeof vi.fn>;
    findProjectAdminMembership: ReturnType<typeof vi.fn>;
    findUsers: ReturnType<typeof vi.fn>;
    findActiveUserByEmail: ReturnType<typeof vi.fn>;
    findUserById: ReturnType<typeof vi.fn>;
    createUser: ReturnType<typeof vi.fn>;
    addProjectMember: ReturnType<typeof vi.fn>;
    updateUserStatus: ReturnType<typeof vi.fn>;
    revokeUserRefreshTokens: ReturnType<typeof vi.fn>;
  };
  let mockAudit: { record: ReturnType<typeof vi.fn> };

  const adminId = "01938b00-0000-7000-8000-000000000001";
  const targetUserId = "01938b00-0000-7000-8000-000000000002";
  const projectId = "01938b00-0000-7000-8000-000000000010";
  const now = new Date("2026-01-01T00:00:00.000Z");

  beforeEach(() => {
    mockDb = {
      transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };
    mockRepo = {
      hasAnyAdminRole: vi.fn().mockResolvedValue(true),
      findProjectAdminMembership: vi.fn().mockResolvedValue(true),
      findUsers: vi.fn().mockResolvedValue({ items: [], total: 0 }),
      findActiveUserByEmail: vi.fn().mockResolvedValue(null),
      findUserById: vi.fn(),
      createUser: vi.fn(),
      addProjectMember: vi.fn().mockResolvedValue(undefined),
      updateUserStatus: vi.fn(),
      revokeUserRefreshTokens: vi.fn().mockResolvedValue(undefined),
    };
    mockAudit = {
      record: vi.fn().mockResolvedValue(undefined),
    };

    service = new UsersService(
      mockDb as unknown as DrizzleDatabase,
      mockRepo as unknown as UsersRepository,
      mockAudit as unknown as AuditLogsService,
    );
  });

  it("rejects listing users if caller is not an ADMIN of any project", async () => {
    mockRepo.hasAnyAdminRole.mockResolvedValue(false);

    await expect(service.listUsers(adminId, { page: 1, limit: 20 })).rejects.toMatchObject({
      code: ErrorCode.USER_FORBIDDEN,
    });
  });

  it("creates a user and assigns them to a project atomically", async () => {
    mockRepo.createUser.mockResolvedValue({
      id: targetUserId,
      email: "new.qa@spectrace.local",
      fullName: "New QA",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.createUser(
      adminId,
      {
        email: "new.qa@spectrace.local",
        fullName: "New QA",
        password: "Password123!",
        projectId,
        role: "QA",
      },
      { ipAddress: "127.0.0.1", userAgent: "vitest" },
    );

    expect(result.email).toBe("new.qa@spectrace.local");
    expect(mockRepo.createUser).toHaveBeenCalledTimes(1);
    expect(mockRepo.addProjectMember).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId,
        userId: targetUserId,
        role: "QA",
        invitedBy: adminId,
      }),
      expect.anything(),
    );
    expect(mockAudit.record).toHaveBeenCalledTimes(1);
  });

  it("rejects creating a user when email already exists", async () => {
    mockRepo.findActiveUserByEmail.mockResolvedValue({
      id: targetUserId,
      email: "dup@spectrace.local",
      fullName: "Dup",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    await expect(
      service.createUser(
        adminId,
        {
          email: "dup@spectrace.local",
          fullName: "Dup",
          password: "Password123!",
        },
        { ipAddress: null, userAgent: null },
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.AUTH_EMAIL_ALREADY_EXISTS,
    });
  });

  it("rejects creating a user with project assignment if caller is not ADMIN of that project", async () => {
    mockRepo.findProjectAdminMembership.mockResolvedValue(false);

    await expect(
      service.createUser(
        adminId,
        {
          email: "new.dev@spectrace.local",
          fullName: "New Dev",
          password: "Password123!",
          projectId,
          role: "DEV",
        },
        { ipAddress: null, userAgent: null },
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.PROJECT_FORBIDDEN_ROLE,
    });
  });

  it("prevents an admin from disabling their own account", async () => {
    await expect(
      service.updateUserStatus(adminId, adminId, { isActive: false }),
    ).rejects.toMatchObject({
      code: ErrorCode.USER_CANNOT_DISABLE_SELF,
    });
  });

  it("revokes refresh tokens when disabling another user", async () => {
    mockRepo.findUserById.mockResolvedValue({
      id: targetUserId,
      email: "member@spectrace.local",
      fullName: "Member",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    mockRepo.updateUserStatus.mockResolvedValue({
      id: targetUserId,
      email: "member@spectrace.local",
      fullName: "Member",
      isActive: false,
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.updateUserStatus(adminId, targetUserId, { isActive: false });

    expect(result.isActive).toBe(false);
    expect(mockRepo.revokeUserRefreshTokens).toHaveBeenCalledWith(targetUserId, expect.anything());
  });
});
