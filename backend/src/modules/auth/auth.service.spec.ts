import { createHash } from "node:crypto";
import { HttpStatus } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { ErrorCode } from "@spectrace/shared";
import argon2 from "argon2";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppException } from "../../common/exceptions/app.exception.js";
import type { BackendEnv } from "../../config/env.schema.js";
import type { DrizzleDatabase } from "../../database/database.module.js";
import type { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type { AuthRepository } from "./auth.repository.js";
import { AuthService } from "./auth.service.js";

describe("AuthService", () => {
  let service: AuthService;
  let mockDb: { transaction: ReturnType<typeof vi.fn> };
  let mockRepo: {
    findActiveUserByEmail: ReturnType<typeof vi.fn>;
    findActiveUserById: ReturnType<typeof vi.fn>;
    createUser: ReturnType<typeof vi.fn>;
    insertRefreshToken: ReturnType<typeof vi.fn>;
    findRefreshTokenByHash: ReturnType<typeof vi.fn>;
    markRefreshTokenReplaced: ReturnType<typeof vi.fn>;
    revokeRefreshTokenByHash: ReturnType<typeof vi.fn>;
    revokeTokenFamily: ReturnType<typeof vi.fn>;
  };
  let mockJwt: { signAsync: ReturnType<typeof vi.fn> };
  let mockConfig: { get: ReturnType<typeof vi.fn> };
  let mockAudit: { record: ReturnType<typeof vi.fn> };

  const sampleUser = {
    id: "01938b00-0000-7000-8000-000000000001",
    email: "qa@spectrace.dev",
    fullName: "Minh Tran (QA)",
    isActive: true,
    createdAt: new Date("2026-12-03T10:00:00.000Z"),
  };

  beforeEach(() => {
    mockDb = {
      transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };
    mockRepo = {
      findActiveUserByEmail: vi.fn(),
      findActiveUserById: vi.fn(),
      createUser: vi.fn(),
      insertRefreshToken: vi.fn(),
      findRefreshTokenByHash: vi.fn(),
      markRefreshTokenReplaced: vi.fn(),
      revokeRefreshTokenByHash: vi.fn(),
      revokeTokenFamily: vi.fn(),
    };
    mockJwt = {
      signAsync: vi.fn().mockResolvedValue("signed-jwt-token"),
    };
    mockConfig = {
      get: vi.fn((key: string) => {
        if (key === "REFRESH_TOKEN_EXPIRES_DAYS") return 7;
        return undefined;
      }),
    };
    mockAudit = {
      record: vi.fn().mockResolvedValue(undefined),
    };

    service = new AuthService(
      mockDb as unknown as DrizzleDatabase,
      mockRepo as unknown as AuthRepository,
      mockJwt as unknown as JwtService,
      mockConfig as unknown as ConfigService<BackendEnv, true>,
      mockAudit as unknown as AuditLogsService,
    );
  });

  it("registers a new user, hashes password with Argon2id, and issues tokens", async () => {
    mockRepo.findActiveUserByEmail.mockResolvedValue(null);
    mockRepo.createUser.mockResolvedValue(sampleUser);

    const result = await service.register(
      { email: "qa@spectrace.dev", fullName: "Minh Tran (QA)", password: "Password@123" },
      { ipAddress: "127.0.0.1", userAgent: "vitest" },
    );

    expect(result.payload.accessToken).toBe("signed-jwt-token");
    expect(result.payload.user.email).toBe("qa@spectrace.dev");
    expect(result.refreshToken.length).toBeGreaterThan(20);
    expect(mockRepo.createUser).toHaveBeenCalledTimes(1);
    const createdArgs = mockRepo.createUser.mock.calls[0]?.[0] as { passwordHash: string };
    expect(createdArgs.passwordHash).toMatch(/^\$argon2id\$/);
    expect(mockRepo.insertRefreshToken).toHaveBeenCalledTimes(1);
    expect(mockAudit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "CREATE", entityType: "USER" }),
    );
  });

  it("rejects duplicate email registration with 409 AUTH_EMAIL_ALREADY_EXISTS", async () => {
    mockRepo.findActiveUserByEmail.mockResolvedValue({ ...sampleUser, passwordHash: "hash" });

    await expect(
      service.register(
        { email: "qa@spectrace.dev", fullName: "Dup", password: "Password@123" },
        {},
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.AUTH_EMAIL_ALREADY_EXISTS,
    });
  });

  it("logs in with valid Argon2id credentials and rejects invalid password", async () => {
    const hash = await argon2.hash("Demo@123456", { type: argon2.argon2id });
    mockRepo.findActiveUserByEmail.mockResolvedValue({ ...sampleUser, passwordHash: hash });

    const ok = await service.login({ email: "qa@spectrace.dev", password: "Demo@123456" }, {});
    expect(ok.payload.accessToken).toBe("signed-jwt-token");

    await expect(
      service.login({ email: "qa@spectrace.dev", password: "WrongPassword" }, {}),
    ).rejects.toThrow(AppException);
  });

  it("rotates refresh token inside a transaction and marks old token replaced", async () => {
    const rawToken = "valid-raw-refresh-token";
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");

    mockRepo.findRefreshTokenByHash.mockResolvedValue({
      id: "old-token-id",
      userId: sampleUser.id,
      familyId: "family-1",
      tokenHash,
      replacedByTokenId: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(),
    });
    mockRepo.findActiveUserById.mockResolvedValue(sampleUser);

    const rotated = await service.refresh(rawToken);
    expect(rotated.payload.accessToken).toBe("signed-jwt-token");
    expect(rotated.refreshToken).not.toBe(rawToken);
    expect(mockRepo.insertRefreshToken).toHaveBeenCalledWith(
      expect.objectContaining({ familyId: "family-1", userId: sampleUser.id }),
      expect.anything(),
    );
    expect(mockRepo.markRefreshTokenReplaced).toHaveBeenCalledWith(
      "old-token-id",
      expect.any(String),
      expect.any(Date),
      expect.anything(),
    );
  });

  it("revokes entire token family and throws AUTH_TOKEN_REUSED when a revoked token is reused", async () => {
    const rawToken = "reused-raw-token";
    mockRepo.findRefreshTokenByHash.mockResolvedValue({
      id: "revoked-token-id",
      userId: sampleUser.id,
      familyId: "compromised-family",
      tokenHash: "hash",
      replacedByTokenId: "newer-token-id",
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(Date.now() - 10_000),
      createdAt: new Date(),
    });

    let caught: unknown;
    try {
      await service.refresh(rawToken);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(AppException);
    expect((caught as AppException).code).toBe(ErrorCode.AUTH_TOKEN_REUSED);
    expect((caught as AppException).getStatus()).toBe(HttpStatus.UNAUTHORIZED);
    expect(mockRepo.revokeTokenFamily).toHaveBeenCalledWith("compromised-family", expect.any(Date));
  });
});
