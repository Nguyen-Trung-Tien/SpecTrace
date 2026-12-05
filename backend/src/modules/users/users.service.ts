import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import {
  type AdminUserSummary,
  type CreateUserRequest,
  ErrorCode,
  type ListUsersQuery,
  type PaginationMeta,
  type UpdateUserStatusRequest,
} from "@spectrace/shared";
import * as argon2 from "argon2";
import { uuidv7 } from "uuidv7";
import { AppException } from "../../common/exceptions/app.exception.js";
import { DRIZZLE_DB, type DrizzleDatabase } from "../../database/database.module.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { type UserRow, UsersRepository } from "./users.repository.js";

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

@Injectable()
export class UsersService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase,
    private readonly usersRepository: UsersRepository,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private toSummary(row: UserRow): AdminUserSummary {
    return {
      id: row.id,
      email: row.email,
      fullName: row.fullName,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async assertSystemAdmin(actorId: string): Promise<void> {
    const isAdmin = await this.usersRepository.hasAnyAdminRole(actorId);
    if (!isAdmin) {
      throw new AppException(
        ErrorCode.USER_FORBIDDEN,
        HttpStatus.FORBIDDEN,
        "Only project administrators can manage user accounts",
      );
    }
  }

  async listUsers(
    actorId: string,
    query: ListUsersQuery,
  ): Promise<{ items: AdminUserSummary[]; pagination: PaginationMeta }> {
    await this.assertSystemAdmin(actorId);

    const isActiveFilter =
      query.isActive === "true" ? true : query.isActive === "false" ? false : undefined;

    const { items, total } = await this.usersRepository.findUsers({
      page: query.page,
      limit: query.limit,
      q: query.q,
      isActive: isActiveFilter,
    });

    const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

    return {
      items: items.map((row) => this.toSummary(row)),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1,
      },
    };
  }

  async createUser(
    actorId: string,
    dto: CreateUserRequest,
    meta: RequestMeta,
  ): Promise<AdminUserSummary> {
    await this.assertSystemAdmin(actorId);

    const existing = await this.usersRepository.findActiveUserByEmail(dto.email);
    if (existing) {
      throw new AppException(
        ErrorCode.AUTH_EMAIL_ALREADY_EXISTS,
        HttpStatus.CONFLICT,
        "An account with this email already exists",
      );
    }

    if (dto.projectId) {
      const canManageProject = await this.usersRepository.findProjectAdminMembership(
        dto.projectId,
        actorId,
      );
      if (!canManageProject) {
        throw new AppException(
          ErrorCode.PROJECT_FORBIDDEN_ROLE,
          HttpStatus.FORBIDDEN,
          "You must be an ADMIN of the target project to add members directly",
        );
      }
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    const userId = uuidv7();
    const assignedRole = dto.role ?? "QA";

    const created = await this.db.transaction(async (tx) => {
      const user = await this.usersRepository.createUser(
        {
          id: userId,
          email: dto.email,
          fullName: dto.fullName,
          passwordHash,
        },
        tx,
      );

      if (dto.projectId) {
        const memberId = uuidv7();
        await this.usersRepository.addProjectMember(
          {
            id: memberId,
            projectId: dto.projectId,
            userId: user.id,
            role: assignedRole,
            invitedBy: actorId,
          },
          tx,
        );

        await this.auditLogsService.record(tx, {
          projectId: dto.projectId,
          actorId,
          entityType: "PROJECT_MEMBER",
          entityId: memberId,
          action: "CREATE",
          diffJson: {
            email: user.email,
            fullName: user.fullName,
            role: assignedRole,
            createdAccount: true,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
      }

      return user;
    });

    return this.toSummary(created);
  }

  async updateUserStatus(
    actorId: string,
    targetUserId: string,
    dto: UpdateUserStatusRequest,
  ): Promise<AdminUserSummary> {
    await this.assertSystemAdmin(actorId);

    if (actorId === targetUserId && !dto.isActive) {
      throw new AppException(
        ErrorCode.USER_CANNOT_DISABLE_SELF,
        HttpStatus.BAD_REQUEST,
        "You cannot disable your own account",
      );
    }

    const target = await this.usersRepository.findUserById(targetUserId);
    if (!target) {
      throw new AppException(ErrorCode.USER_NOT_FOUND, HttpStatus.NOT_FOUND, "User not found");
    }

    const updated = await this.db.transaction(async (tx) => {
      const row = await this.usersRepository.updateUserStatus(targetUserId, dto.isActive, tx);
      if (!dto.isActive) {
        await this.usersRepository.revokeUserRefreshTokens(targetUserId, tx);
      }
      return row;
    });

    if (!updated) {
      throw new AppException(ErrorCode.USER_NOT_FOUND, HttpStatus.NOT_FOUND, "User not found");
    }

    return this.toSummary(updated);
  }
}
