import { Inject, Injectable } from "@nestjs/common";
import type { ListNotificationsQuery, NotificationType, ProjectRole } from "@spectrace/shared";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import { DRIZZLE_DB, type DbOrTx, type DrizzleDatabase } from "../../database/database.module.js";
import { notifications, projectMembers } from "../../database/schema/index.js";

export interface NotificationRow {
  id: string;
  userId: string;
  projectId: string;
  type: NotificationType;
  title: string;
  metadata: Record<string, unknown> | null;
  link: string | null;
  isRead: boolean;
  createdAt: Date;
}

export interface CreateNotificationInput {
  userId: string;
  projectId: string;
  type: NotificationType;
  title: string;
  metadata?: Record<string, unknown> | null;
  link?: string | null;
}

@Injectable()
export class NotificationsRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async findByUser(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<{ items: NotificationRow[]; total: number; unreadCount: number }> {
    const conditions = [eq(notifications.userId, userId)];

    if (query.unreadOnly) {
      conditions.push(eq(notifications.isRead, false));
    }
    if (query.projectId) {
      conditions.push(eq(notifications.projectId, query.projectId));
    }

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.limit;

    const [rows, countRows, unreadRows] = await Promise.all([
      this.db
        .select()
        .from(notifications)
        .where(whereClause)
        .orderBy(desc(notifications.createdAt))
        .limit(query.limit)
        .offset(offset),
      this.db.select({ count: sql<number>`count(*)::int` }).from(notifications).where(whereClause),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false))),
    ]);

    return {
      items: rows,
      total: countRows[0]?.count ?? 0,
      unreadCount: unreadRows[0]?.count ?? 0,
    };
  }

  async markRead(userId: string, notificationId: string): Promise<NotificationRow | null> {
    const [updated] = await this.db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .returning();

    return updated ?? null;
  }

  async markAllRead(userId: string): Promise<number> {
    const updated = await this.db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)))
      .returning({ id: notifications.id });

    return updated.length;
  }

  async insertMany(tx: DbOrTx, rows: CreateNotificationInput[]): Promise<void> {
    if (rows.length === 0) {
      return;
    }

    await tx.insert(notifications).values(
      rows.map((row) => ({
        id: uuidv7(),
        userId: row.userId,
        projectId: row.projectId,
        type: row.type,
        title: row.title,
        metadata: row.metadata ?? null,
        link: row.link ?? null,
        isRead: false,
      })),
    );
  }

  async findProjectMemberIdsByRoles(
    tx: DbOrTx | undefined,
    projectId: string,
    roles: ProjectRole[],
    excludeUserId?: string | null,
  ): Promise<string[]> {
    const executor = tx ?? this.db;
    const conditions = [eq(projectMembers.projectId, projectId)];

    if (roles.length > 0) {
      conditions.push(inArray(projectMembers.role, roles));
    }
    if (excludeUserId) {
      conditions.push(ne(projectMembers.userId, excludeUserId));
    }

    const rows = await executor
      .select({ userId: projectMembers.userId })
      .from(projectMembers)
      .where(and(...conditions));

    return rows.map((row) => row.userId);
  }
}
