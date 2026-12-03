import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ErrorCode, type ProjectRole, Role } from "@spectrace/shared";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import type { AuthenticatedUser } from "../../../common/decorators/current-user.decorator.js";
import { ROLES_KEY } from "../../../common/decorators/roles.decorator.js";
import { AppException } from "../../../common/exceptions/app.exception.js";
import { ProjectsRepository } from "../projects.repository.js";

const uuidSchema = z.string().uuid();

@Injectable()
export class ProjectRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly projectsRepository: ProjectsRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<
      FastifyRequest<{ Params: { projectId?: string } }> & {
        user?: AuthenticatedUser;
        projectRole?: ProjectRole;
      }
    >();

    const user = request.user;
    if (!user) {
      throw new AppException(
        ErrorCode.AUTH_UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        "Authentication required",
      );
    }

    const projectId = request.params?.projectId;
    if (!projectId || !uuidSchema.safeParse(projectId).success) {
      throw new AppException(
        ErrorCode.COMMON_VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        "Invalid projectId UUID parameter",
      );
    }

    const project = await this.projectsRepository.findActiveProjectById(projectId);
    if (!project) {
      throw new AppException(
        ErrorCode.PROJECT_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Project not found",
      );
    }

    const membership = await this.projectsRepository.findMembership(projectId, user.id);
    if (!membership) {
      throw new AppException(
        ErrorCode.PROJECT_ACCESS_DENIED,
        HttpStatus.FORBIDDEN,
        "You do not have access to this project",
      );
    }

    const allowedRoles = this.reflector.getAllAndOverride<ProjectRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (
      membership.role !== Role.ADMIN &&
      allowedRoles &&
      allowedRoles.length > 0 &&
      !allowedRoles.includes(membership.role)
    ) {
      throw new AppException(
        ErrorCode.PROJECT_FORBIDDEN_ROLE,
        HttpStatus.FORBIDDEN,
        "Your project role is not permitted to perform this action",
        { requiredRoles: allowedRoles, currentRole: membership.role },
      );
    }

    request.projectRole = membership.role;
    return true;
  }
}
