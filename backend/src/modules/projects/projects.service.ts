import { HttpStatus, Inject, Injectable, Optional } from "@nestjs/common";
import {
  type AddProjectMemberRequest,
  type CreateProjectRequest,
  ErrorCode,
  type ProjectDetail,
  type ProjectMember,
  type ProjectSummary,
  type UpdateProjectMemberRoleRequest,
  type UpdateProjectRequest,
} from "@spectrace/shared";
import { uuidv7 } from "uuidv7";
import { AppException } from "../../common/exceptions/app.exception.js";
import { DRIZZLE_DB, type DrizzleDatabase } from "../../database/database.module.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type { RequestMeta } from "../auth/auth.service.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { ProjectsRepository } from "./projects.repository.js";

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase,
    private readonly projectsRepository: ProjectsRepository,
    private readonly auditLogsService: AuditLogsService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async listForUser(userId: string): Promise<ProjectSummary[]> {
    const rows = await this.projectsRepository.listProjectsForUser(userId);
    return rows.map((row) => ({
      id: row.id,
      key: row.key,
      name: row.name,
      description: row.description,
      myRole: row.myRole,
      memberCount: row.memberCount,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  async create(
    userId: string,
    dto: CreateProjectRequest,
    meta: RequestMeta,
  ): Promise<ProjectDetail> {
    const normalizedKey = dto.key.toUpperCase();
    const existing = await this.projectsRepository.findActiveProjectByKey(normalizedKey);
    if (existing) {
      throw new AppException(
        ErrorCode.PROJECT_KEY_ALREADY_EXISTS,
        HttpStatus.CONFLICT,
        `Project key '${normalizedKey}' is already in use`,
      );
    }

    const projectId = uuidv7();
    const memberId = uuidv7();

    const created = await this.db.transaction(async (tx) => {
      const project = await this.projectsRepository.createProject(
        {
          id: projectId,
          key: normalizedKey,
          name: dto.name,
          description: dto.description ?? null,
          createdBy: userId,
        },
        tx,
      );

      await this.projectsRepository.addMember(
        {
          id: memberId,
          projectId: project.id,
          userId,
          role: "ADMIN",
          invitedBy: userId,
        },
        tx,
      );

      await this.auditLogsService.record(tx, {
        projectId: project.id,
        actorId: userId,
        entityType: "PROJECT",
        entityId: project.id,
        entityCode: project.key,
        action: "CREATE",
        diffJson: { key: project.key, name: project.name },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return project;
    });

    return {
      id: created.id,
      key: created.key,
      name: created.name,
      description: created.description,
      createdBy: created.createdBy,
      myRole: "ADMIN",
      memberCount: 1,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async getById(projectId: string, userId: string): Promise<ProjectDetail> {
    const detail = await this.projectsRepository.getProjectDetailForUser(projectId, userId);
    if (!detail) {
      throw new AppException(
        ErrorCode.PROJECT_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Project not found",
      );
    }
    return {
      id: detail.id,
      key: detail.key,
      name: detail.name,
      description: detail.description,
      createdBy: detail.createdBy,
      myRole: detail.myRole,
      memberCount: detail.memberCount,
      createdAt: detail.createdAt.toISOString(),
      updatedAt: detail.updatedAt.toISOString(),
    };
  }

  async update(
    projectId: string,
    userId: string,
    dto: UpdateProjectRequest,
    meta: RequestMeta,
  ): Promise<ProjectDetail> {
    const existing = await this.projectsRepository.findActiveProjectById(projectId);
    if (!existing) {
      throw new AppException(
        ErrorCode.PROJECT_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Project not found",
      );
    }

    await this.db.transaction(async (tx) => {
      await this.projectsRepository.updateProject(projectId, dto, tx);
      await this.auditLogsService.record(tx, {
        projectId,
        actorId: userId,
        entityType: "PROJECT",
        entityId: projectId,
        entityCode: existing.key,
        action: "UPDATE",
        diffJson: {
          before: { name: existing.name, description: existing.description },
          after: {
            name: dto.name ?? existing.name,
            description: dto.description !== undefined ? dto.description : existing.description,
          },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return this.getById(projectId, userId);
  }

  async softDelete(
    projectId: string,
    userId: string,
    meta: RequestMeta,
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.projectsRepository.findActiveProjectById(projectId);
    if (!existing) {
      throw new AppException(
        ErrorCode.PROJECT_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Project not found",
      );
    }

    await this.db.transaction(async (tx) => {
      await this.projectsRepository.softDeleteProject(projectId, tx);
      await this.auditLogsService.record(tx, {
        projectId,
        actorId: userId,
        entityType: "PROJECT",
        entityId: projectId,
        entityCode: existing.key,
        action: "DELETE",
        diffJson: { key: existing.key, name: existing.name },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return { deleted: true, id: projectId };
  }

  async listMembers(projectId: string): Promise<ProjectMember[]> {
    const rows = await this.projectsRepository.listMembers(projectId);
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      fullName: row.fullName,
      email: row.email,
      role: row.role,
      joinedAt: row.joinedAt.toISOString(),
    }));
  }

  async addMember(
    projectId: string,
    actorId: string,
    dto: AddProjectMemberRequest,
    meta: RequestMeta,
  ): Promise<ProjectMember> {
    const targetUser = await this.projectsRepository.findActiveUserByEmail(dto.email);
    if (!targetUser) {
      throw new AppException(
        ErrorCode.PROJECT_USER_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        `No active user found with email '${dto.email}'`,
      );
    }

    const existingMembership = await this.projectsRepository.findMembership(
      projectId,
      targetUser.id,
    );
    if (existingMembership) {
      throw new AppException(
        ErrorCode.PROJECT_MEMBER_ALREADY_EXISTS,
        HttpStatus.CONFLICT,
        "User is already a member of this project",
      );
    }

    const memberId = uuidv7();
    const created = await this.db.transaction(async (tx) => {
      const member = await this.projectsRepository.addMember(
        {
          id: memberId,
          projectId,
          userId: targetUser.id,
          role: dto.role,
          invitedBy: actorId,
        },
        tx,
      );

      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "PROJECT_MEMBER",
        entityId: member.id,
        action: "MEMBER_ADD",
        diffJson: { userId: targetUser.id, email: targetUser.email, role: dto.role },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      await this.notificationsService?.notifyProjectUsersInTx(tx, {
        projectId,
        actorId,
        explicitUserIds: [targetUser.id],
        type: "MEMBER_ADDED",
        title: `You were added to project as ${dto.role}`,
        metadata: { role: dto.role },
        link: `/projects/${projectId}`,
      });

      return member;
    });

    this.notificationsService?.emitProjectEventAfterCommit({
      projectId,
      type: "member.updated",
      actorId,
      entityCode: null,
      message: `${targetUser.fullName} joined project as ${dto.role}`,
      metadata: { fullName: targetUser.fullName, role: dto.role },
      link: `/projects/${projectId}/settings`,
      recipientUserIds: targetUser.id !== actorId ? [targetUser.id] : [],
    });

    return {
      id: created.id,
      userId: targetUser.id,
      fullName: targetUser.fullName,
      email: targetUser.email,
      role: created.role,
      joinedAt: created.createdAt.toISOString(),
    };
  }

  async updateMemberRole(
    projectId: string,
    memberId: string,
    actorId: string,
    dto: UpdateProjectMemberRoleRequest,
    meta: RequestMeta,
  ): Promise<ProjectMember> {
    const targetMember = await this.projectsRepository.findMemberById(projectId, memberId);
    if (!targetMember) {
      throw new AppException(
        ErrorCode.PROJECT_USER_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Project member not found",
      );
    }

    if (targetMember.role === "ADMIN" && dto.role !== "ADMIN") {
      const adminCount = await this.projectsRepository.countAdmins(projectId);
      if (adminCount <= 1) {
        throw new AppException(
          ErrorCode.PROJECT_LAST_ADMIN,
          HttpStatus.CONFLICT,
          "Cannot demote the last ADMIN of the project",
        );
      }
    }

    await this.db.transaction(async (tx) => {
      await this.projectsRepository.updateMemberRole(projectId, memberId, dto.role, tx);
      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "PROJECT_MEMBER",
        entityId: memberId,
        action: "MEMBER_ROLE_CHANGE",
        diffJson: {
          userId: targetMember.userId,
          beforeRole: targetMember.role,
          afterRole: dto.role,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return {
      id: targetMember.id,
      userId: targetMember.userId,
      fullName: targetMember.fullName,
      email: targetMember.email,
      role: dto.role,
      joinedAt: targetMember.createdAt.toISOString(),
    };
  }

  async removeMember(
    projectId: string,
    memberId: string,
    actorId: string,
    meta: RequestMeta,
  ): Promise<{ removed: true; id: string }> {
    const targetMember = await this.projectsRepository.findMemberById(projectId, memberId);
    if (!targetMember) {
      throw new AppException(
        ErrorCode.PROJECT_USER_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Project member not found",
      );
    }

    if (targetMember.role === "ADMIN") {
      const adminCount = await this.projectsRepository.countAdmins(projectId);
      if (adminCount <= 1) {
        throw new AppException(
          ErrorCode.PROJECT_LAST_ADMIN,
          HttpStatus.CONFLICT,
          "Cannot remove the last ADMIN from the project",
        );
      }
    }

    await this.db.transaction(async (tx) => {
      await this.projectsRepository.removeMember(projectId, memberId, tx);
      await this.auditLogsService.record(tx, {
        projectId,
        actorId,
        entityType: "PROJECT_MEMBER",
        entityId: memberId,
        action: "MEMBER_REMOVE",
        diffJson: {
          userId: targetMember.userId,
          email: targetMember.email,
          role: targetMember.role,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return { removed: true, id: memberId };
  }
}
