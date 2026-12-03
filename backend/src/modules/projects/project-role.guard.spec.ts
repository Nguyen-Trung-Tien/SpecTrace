import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ErrorCode } from "@spectrace/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppException } from "../../common/exceptions/app.exception.js";
import { ProjectRoleGuard } from "./guards/project-role.guard.js";
import type { ProjectsRepository } from "./projects.repository.js";

describe("ProjectRoleGuard (Anti-IDOR)", () => {
  let guard: ProjectRoleGuard;
  let mockReflector: { getAllAndOverride: ReturnType<typeof vi.fn> };
  let mockRepo: {
    findActiveProjectById: ReturnType<typeof vi.fn>;
    findMembership: ReturnType<typeof vi.fn>;
  };

  const validProjectId = "01938b00-0000-7000-8000-000000000010";
  const validUser = {
    id: "01938b00-0000-7000-8000-000000000001",
    email: "viewer@spectrace.dev",
    fullName: "Viewer User",
  };

  function createContext(request: Record<string, unknown>): ExecutionContext {
    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(() => {
    mockReflector = {
      getAllAndOverride: vi.fn(),
    };
    mockRepo = {
      findActiveProjectById: vi.fn(),
      findMembership: vi.fn(),
    };
    guard = new ProjectRoleGuard(
      mockReflector as unknown as Reflector,
      mockRepo as unknown as ProjectsRepository,
    );
  });

  it("rejects non-UUID projectId with 400 COMMON_VALIDATION_ERROR", async () => {
    const ctx = createContext({ user: validUser, params: { projectId: "not-a-uuid" } });
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({
      code: ErrorCode.COMMON_VALIDATION_ERROR,
    });
  });

  it("returns 404 PROJECT_NOT_FOUND if project does not exist or is soft-deleted", async () => {
    mockRepo.findActiveProjectById.mockResolvedValue(null);
    const ctx = createContext({ user: validUser, params: { projectId: validProjectId } });

    await expect(guard.canActivate(ctx)).rejects.toMatchObject({
      code: ErrorCode.PROJECT_NOT_FOUND,
    });
  });

  it("blocks cross-project IDOR access with 403 PROJECT_ACCESS_DENIED when user is not a member", async () => {
    mockRepo.findActiveProjectById.mockResolvedValue({ id: validProjectId });
    mockRepo.findMembership.mockResolvedValue(null);
    const ctx = createContext({ user: validUser, params: { projectId: validProjectId } });

    await expect(guard.canActivate(ctx)).rejects.toMatchObject({
      code: ErrorCode.PROJECT_ACCESS_DENIED,
    });
  });

  it("blocks member with insufficient role with 403 PROJECT_FORBIDDEN_ROLE", async () => {
    mockRepo.findActiveProjectById.mockResolvedValue({ id: validProjectId });
    mockRepo.findMembership.mockResolvedValue({ role: "VIEWER" });
    mockReflector.getAllAndOverride.mockReturnValue(["ADMIN"]);
    const ctx = createContext({ user: validUser, params: { projectId: validProjectId } });

    let caught: unknown;
    try {
      await guard.canActivate(ctx);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(AppException);
    expect((caught as AppException).code).toBe(ErrorCode.PROJECT_FORBIDDEN_ROLE);
  });

  it("grants access and attaches projectRole when member has allowed role", async () => {
    mockRepo.findActiveProjectById.mockResolvedValue({ id: validProjectId });
    mockRepo.findMembership.mockResolvedValue({ role: "ADMIN" });
    mockReflector.getAllAndOverride.mockReturnValue(["ADMIN"]);
    const req: Record<string, unknown> = {
      user: validUser,
      params: { projectId: validProjectId },
    };
    const ctx = createContext(req);

    const allowed = await guard.canActivate(ctx);
    expect(allowed).toBe(true);
    expect(req.projectRole).toBe("ADMIN");
  });

  it("grants ADMIN access even when route metadata only lists another role", async () => {
    mockRepo.findActiveProjectById.mockResolvedValue({ id: validProjectId });
    mockRepo.findMembership.mockResolvedValue({ role: "ADMIN" });
    mockReflector.getAllAndOverride.mockReturnValue(["VIEWER"]);
    const req: Record<string, unknown> = {
      user: validUser,
      params: { projectId: validProjectId },
    };
    const ctx = createContext(req);

    const allowed = await guard.canActivate(ctx);
    expect(allowed).toBe(true);
    expect(req.projectRole).toBe("ADMIN");
  });
});
