import { Inject, Injectable } from "@nestjs/common";
import type { ProjectRole } from "@spectrace/shared";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { DRIZZLE_DB, type DbOrTx, type DrizzleDatabase } from "../../database/database.module.js";
import { projectMembers, projects, users } from "../../database/schema/index.js";

@Injectable()
export class ProjectsRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async findActiveProjectById(projectId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const rows = await executor
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findActiveProjectByKey(key: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const rows = await executor
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.key, key.toUpperCase()), isNull(projects.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findMembership(projectId: string, userId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const rows = await executor
      .select()
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findMemberById(projectId: string, memberId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const rows = await executor
      .select({
        id: projectMembers.id,
        projectId: projectMembers.projectId,
        userId: projectMembers.userId,
        role: projectMembers.role,
        createdAt: projectMembers.createdAt,
        fullName: users.fullName,
        email: users.email,
      })
      .from(projectMembers)
      .innerJoin(users, eq(projectMembers.userId, users.id))
      .where(
        and(
          eq(projectMembers.id, memberId),
          eq(projectMembers.projectId, projectId),
          isNull(users.deletedAt),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async listProjectsForUser(userId: string) {
    const memberCounts = this.db
      .select({
        projectId: projectMembers.projectId,
        memberCount: count(projectMembers.id).as("member_count"),
      })
      .from(projectMembers)
      .groupBy(projectMembers.projectId)
      .as("mc");

    return this.db
      .select({
        id: projects.id,
        key: projects.key,
        name: projects.name,
        description: projects.description,
        myRole: projectMembers.role,
        memberCount: sql<number>`COALESCE(${memberCounts.memberCount}, 1)::int`,
        createdAt: projects.createdAt,
        updatedAt: projects.updatedAt,
      })
      .from(projectMembers)
      .innerJoin(projects, eq(projectMembers.projectId, projects.id))
      .leftJoin(memberCounts, eq(projects.id, memberCounts.projectId))
      .where(and(eq(projectMembers.userId, userId), isNull(projects.deletedAt)))
      .orderBy(projects.createdAt);
  }

  async getProjectDetailForUser(projectId: string, userId: string) {
    const memberCounts = this.db
      .select({
        projectId: projectMembers.projectId,
        memberCount: count(projectMembers.id).as("member_count"),
      })
      .from(projectMembers)
      .where(eq(projectMembers.projectId, projectId))
      .groupBy(projectMembers.projectId)
      .as("mc");

    const rows = await this.db
      .select({
        id: projects.id,
        key: projects.key,
        name: projects.name,
        description: projects.description,
        createdBy: projects.createdBy,
        myRole: projectMembers.role,
        memberCount: sql<number>`COALESCE(${memberCounts.memberCount}, 1)::int`,
        createdAt: projects.createdAt,
        updatedAt: projects.updatedAt,
      })
      .from(projects)
      .innerJoin(
        projectMembers,
        and(eq(projectMembers.projectId, projects.id), eq(projectMembers.userId, userId)),
      )
      .leftJoin(memberCounts, eq(projects.id, memberCounts.projectId))
      .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
      .limit(1);

    return rows[0] ?? null;
  }

  async createProject(
    data: { id: string; key: string; name: string; description: string | null; createdBy: string },
    tx?: DbOrTx,
  ) {
    const executor = tx ?? this.db;
    const [created] = await executor.insert(projects).values(data).returning();
    if (!created) {
      throw new Error("Failed to insert project record");
    }
    return created;
  }

  async updateProject(
    projectId: string,
    data: { name?: string; description?: string | null },
    tx?: DbOrTx,
  ) {
    const executor = tx ?? this.db;
    const [updated] = await executor
      .update(projects)
      .set({
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
      .returning();
    return updated ?? null;
  }

  async softDeleteProject(projectId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const now = new Date();
    const [deleted] = await executor
      .update(projects)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
      .returning();
    return deleted ?? null;
  }

  async listMembers(projectId: string) {
    return this.db
      .select({
        id: projectMembers.id,
        userId: projectMembers.userId,
        fullName: users.fullName,
        email: users.email,
        role: projectMembers.role,
        joinedAt: projectMembers.createdAt,
      })
      .from(projectMembers)
      .innerJoin(users, eq(projectMembers.userId, users.id))
      .where(and(eq(projectMembers.projectId, projectId), isNull(users.deletedAt)))
      .orderBy(projectMembers.createdAt);
  }

  async findActiveUserByEmail(email: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const rows = await executor
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
      })
      .from(users)
      .where(and(eq(users.email, email.toLowerCase()), isNull(users.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async addMember(
    data: {
      id: string;
      projectId: string;
      userId: string;
      role: ProjectRole;
      invitedBy: string | null;
    },
    tx?: DbOrTx,
  ) {
    const executor = tx ?? this.db;
    const [created] = await executor.insert(projectMembers).values(data).returning();
    if (!created) {
      throw new Error("Failed to insert project member record");
    }
    return created;
  }

  async countAdmins(projectId: string, tx?: DbOrTx): Promise<number> {
    const executor = tx ?? this.db;
    const rows = await executor
      .select({ total: count(projectMembers.id) })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.role, "ADMIN")));
    return Number(rows[0]?.total ?? 0);
  }

  async updateMemberRole(projectId: string, memberId: string, role: ProjectRole, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const [updated] = await executor
      .update(projectMembers)
      .set({ role, updatedAt: new Date() })
      .where(and(eq(projectMembers.id, memberId), eq(projectMembers.projectId, projectId)))
      .returning();
    return updated ?? null;
  }

  async removeMember(projectId: string, memberId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const [removed] = await executor
      .delete(projectMembers)
      .where(and(eq(projectMembers.id, memberId), eq(projectMembers.projectId, projectId)))
      .returning();
    return removed ?? null;
  }
}
