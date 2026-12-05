import { Inject, Injectable } from "@nestjs/common";
import type { ProjectRole } from "@spectrace/shared";
import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { DRIZZLE_DB, type DbOrTx, type DrizzleDatabase } from "../../database/database.module.js";
import { projectMembers, projects, refreshTokens, users } from "../../database/schema/index.js";

export interface UserRow {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class UsersRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async hasAnyAdminRole(userId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: projectMembers.id })
      .from(projectMembers)
      .innerJoin(projects, eq(projectMembers.projectId, projects.id))
      .where(
        and(
          eq(projectMembers.userId, userId),
          eq(projectMembers.role, "ADMIN"),
          isNull(projects.deletedAt),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  async findProjectAdminMembership(projectId: string, userId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: projectMembers.id })
      .from(projectMembers)
      .innerJoin(projects, eq(projectMembers.projectId, projects.id))
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          eq(projectMembers.userId, userId),
          eq(projectMembers.role, "ADMIN"),
          isNull(projects.deletedAt),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  async findUsers(params: {
    page: number;
    limit: number;
    q?: string;
    isActive?: boolean;
  }): Promise<{ items: UserRow[]; total: number }> {
    const conditions = [isNull(users.deletedAt)];

    if (params.q) {
      const pattern = `%${params.q}%`;
      const searchCond = or(ilike(users.email, pattern), ilike(users.fullName, pattern));
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    if (params.isActive !== undefined) {
      conditions.push(eq(users.isActive, params.isActive));
    }

    const whereClause = and(...conditions);
    const offset = (params.page - 1) * params.limit;

    const [items, countRows] = await Promise.all([
      this.db
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          isActive: users.isActive,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
        .from(users)
        .where(whereClause)
        .orderBy(desc(users.createdAt))
        .limit(params.limit)
        .offset(offset),
      this.db.select({ count: sql<number>`count(*)::int` }).from(users).where(whereClause),
    ]);

    return {
      items,
      total: countRows[0]?.count ?? 0,
    };
  }

  async findActiveUserByEmail(email: string, tx?: DbOrTx): Promise<UserRow | null> {
    const executor = tx ?? this.db;
    const rows = await executor
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        isActive: users.isActive,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(and(eq(users.email, email.toLowerCase()), isNull(users.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findUserById(userId: string, tx?: DbOrTx): Promise<UserRow | null> {
    const executor = tx ?? this.db;
    const rows = await executor
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        isActive: users.isActive,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async createUser(
    data: {
      id: string;
      email: string;
      fullName: string;
      passwordHash: string;
    },
    tx: DbOrTx,
  ): Promise<UserRow> {
    const rows = await tx
      .insert(users)
      .values({
        id: data.id,
        email: data.email.toLowerCase(),
        fullName: data.fullName,
        passwordHash: data.passwordHash,
        isActive: true,
      })
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        isActive: users.isActive,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      });
    const row = rows[0];
    if (!row) {
      throw new Error("Failed to insert user record");
    }
    return row;
  }

  async addProjectMember(
    data: {
      id: string;
      projectId: string;
      userId: string;
      role: ProjectRole;
      invitedBy: string;
    },
    tx: DbOrTx,
  ): Promise<void> {
    await tx.insert(projectMembers).values({
      id: data.id,
      projectId: data.projectId,
      userId: data.userId,
      role: data.role,
      invitedBy: data.invitedBy,
    });
  }

  async updateUserStatus(userId: string, isActive: boolean, tx: DbOrTx): Promise<UserRow | null> {
    const rows = await tx
      .update(users)
      .set({
        isActive,
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        isActive: users.isActive,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      });
    return rows[0] ?? null;
  }

  async revokeUserRefreshTokens(userId: string, tx: DbOrTx): Promise<void> {
    await tx
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }
}
