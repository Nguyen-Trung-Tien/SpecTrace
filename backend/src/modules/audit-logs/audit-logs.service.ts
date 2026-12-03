import { Inject, Injectable } from "@nestjs/common";
import type {
  AuditAction,
  AuditEntityType,
  AuditLogItem,
  ListAuditLogsQuery,
  PaginationMeta,
} from "@spectrace/shared";
import { and, desc, eq, sql } from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import { DRIZZLE_DB, type DbOrTx, type DrizzleDatabase } from "../../database/database.module.js";
import { type AuditDiffJson, auditLogs, users } from "../../database/schema/index.js";

export interface RecordAuditInput {
  projectId?: string | null;
  actorId?: string | null;
  entityType: AuditEntityType;
  entityId: string;
  entityCode?: string | null;
  action: AuditAction;
  diffJson?: AuditDiffJson;
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AuditLogsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async record(tx: DbOrTx | undefined, input: RecordAuditInput): Promise<void> {
    const executor = tx ?? this.db;
    await executor.insert(auditLogs).values({
      id: uuidv7(),
      projectId: input.projectId ?? null,
      actorId: input.actorId ?? null,
      entityType: input.entityType,
      entityId: input.entityId,
      entityCode: input.entityCode ?? null,
      action: input.action,
      diffJson: input.diffJson ?? {},
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    });
  }

  async listForProject(
    projectId: string,
    query: ListAuditLogsQuery,
  ): Promise<{ items: AuditLogItem[]; pagination: PaginationMeta }> {
    const conditions = [eq(auditLogs.projectId, projectId)];
    if (query.entityType) {
      conditions.push(eq(auditLogs.entityType, query.entityType));
    }
    if (query.action) {
      conditions.push(eq(auditLogs.action, query.action));
    }
    if (query.actorId) {
      conditions.push(eq(auditLogs.actorId, query.actorId));
    }
    if (query.entityId) {
      conditions.push(eq(auditLogs.entityId, query.entityId));
    }

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.limit;

    const [rows, countRows] = await Promise.all([
      this.db
        .select({
          id: auditLogs.id,
          projectId: auditLogs.projectId,
          actorId: auditLogs.actorId,
          actorName: users.fullName,
          actorEmail: users.email,
          entityType: auditLogs.entityType,
          entityId: auditLogs.entityId,
          entityCode: auditLogs.entityCode,
          action: auditLogs.action,
          diffJson: auditLogs.diffJson,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .leftJoin(users, eq(auditLogs.actorId, users.id))
        .where(whereClause)
        .orderBy(desc(auditLogs.createdAt))
        .limit(query.limit)
        .offset(offset),
      this.db.select({ count: sql<number>`count(*)::int` }).from(auditLogs).where(whereClause),
    ]);

    const total = countRows[0]?.count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      items: rows.map((r) => ({
        id: r.id,
        projectId: r.projectId,
        actorId: r.actorId,
        actorName: r.actorName ?? null,
        actorEmail: r.actorEmail ?? null,
        entityType: r.entityType,
        entityId: r.entityId,
        entityCode: r.entityCode,
        action: r.action,
        diffJson: r.diffJson,
        createdAt: r.createdAt.toISOString(),
      })),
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
}
