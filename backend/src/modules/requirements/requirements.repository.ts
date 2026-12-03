import { Inject, Injectable } from "@nestjs/common";
import {
  type NotificationType,
  type PriorityLevel,
  PriorityLevelSchema,
  type RequirementListQuery,
  type RequirementStatus,
  RequirementStatusSchema,
  type TestCaseStatus,
} from "@spectrace/shared";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  ne,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import { DRIZZLE_DB, type DbOrTx, type DrizzleDatabase } from "../../database/database.module.js";
import {
  notifications,
  projectMembers,
  reqTestcaseLinks,
  requirementVersions,
  requirements,
  testCases,
} from "../../database/schema/index.js";

function parseEnumFilter<T extends string>(
  raw: string | undefined,
  schema: { safeParse: (v: unknown) => { success: boolean; data?: T } },
): T[] {
  if (!raw) return [];
  const result: T[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const parsed = schema.safeParse(trimmed);
    if (parsed.success && parsed.data !== undefined) {
      result.push(parsed.data);
    }
  }
  return result;
}

export interface RequirementCounts {
  linkedTestCaseCount: number;
  needsReviewCount: number;
}

export interface LinkedTestCaseRow {
  id: string;
  code: string;
  title: string;
  status: TestCaseStatus;
  priority: PriorityLevel;
  linkedReqVersion: number;
}

@Injectable()
export class RequirementsRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async list(projectId: string, query: RequirementListQuery) {
    const conditions = [eq(requirements.projectId, projectId), isNull(requirements.deletedAt)];

    if (query.q && query.q.length > 0) {
      const pattern = `%${query.q}%`;
      const searchCond = or(ilike(requirements.code, pattern), ilike(requirements.title, pattern));
      if (searchCond) conditions.push(searchCond);
    }

    const statuses = parseEnumFilter<RequirementStatus>(query.status, RequirementStatusSchema);
    if (statuses.length > 0) {
      conditions.push(inArray(requirements.status, statuses));
    }

    const priorities = parseEnumFilter<PriorityLevel>(query.priority, PriorityLevelSchema);
    if (priorities.length > 0) {
      conditions.push(inArray(requirements.priority, priorities));
    }

    if (query.uncoveredOnly) {
      conditions.push(
        notExists(
          this.db
            .select({ one: sql`1` })
            .from(reqTestcaseLinks)
            .innerJoin(testCases, eq(reqTestcaseLinks.testCaseId, testCases.id))
            .where(
              and(
                eq(reqTestcaseLinks.requirementId, requirements.id),
                eq(reqTestcaseLinks.projectId, projectId),
                isNull(testCases.deletedAt),
              ),
            ),
        ),
      );
    }

    const whereClause = and(...conditions);

    const sortColumns = {
      createdAt: requirements.createdAt,
      updatedAt: requirements.updatedAt,
      code: requirements.code,
      priority: requirements.priority,
      status: requirements.status,
      version: requirements.version,
    } as const;

    const sortColumn = sortColumns[query.sortBy] ?? requirements.updatedAt;
    const orderExpr = query.sortOrder === "asc" ? asc(sortColumn) : desc(sortColumn);
    const offset = (query.page - 1) * query.limit;

    const [totalRow] = await this.db
      .select({ total: count() })
      .from(requirements)
      .where(whereClause);

    const rows = await this.db
      .select()
      .from(requirements)
      .where(whereClause)
      .orderBy(orderExpr, desc(requirements.id))
      .limit(query.limit)
      .offset(offset);

    const reqIds = rows.map((r) => r.id);
    const countsMap = new Map<string, RequirementCounts>();

    if (reqIds.length > 0) {
      const linkCounts = await this.db
        .select({
          requirementId: reqTestcaseLinks.requirementId,
          linkedTestCaseCount: count(testCases.id),
          needsReviewCount: sql<number>`COUNT(*) FILTER (WHERE ${testCases.status} = 'NEEDS_REVIEW')::int`,
        })
        .from(reqTestcaseLinks)
        .innerJoin(testCases, eq(reqTestcaseLinks.testCaseId, testCases.id))
        .where(
          and(
            eq(reqTestcaseLinks.projectId, projectId),
            inArray(reqTestcaseLinks.requirementId, reqIds),
            isNull(testCases.deletedAt),
          ),
        )
        .groupBy(reqTestcaseLinks.requirementId);

      for (const lc of linkCounts) {
        countsMap.set(lc.requirementId, {
          linkedTestCaseCount: Number(lc.linkedTestCaseCount),
          needsReviewCount: Number(lc.needsReviewCount),
        });
      }
    }

    return {
      rows,
      countsMap,
      total: Number(totalRow?.total ?? 0),
    };
  }

  async findById(projectId: string, reqId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const rows = await executor
      .select()
      .from(requirements)
      .where(
        and(
          eq(requirements.id, reqId),
          eq(requirements.projectId, projectId),
          isNull(requirements.deletedAt),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async findLinkedTestCases(
    projectId: string,
    reqId: string,
    tx?: DbOrTx,
  ): Promise<LinkedTestCaseRow[]> {
    const executor = tx ?? this.db;
    return executor
      .select({
        id: testCases.id,
        code: testCases.code,
        title: testCases.title,
        status: testCases.status,
        priority: testCases.priority,
        linkedReqVersion: reqTestcaseLinks.linkedReqVersion,
      })
      .from(reqTestcaseLinks)
      .innerJoin(testCases, eq(reqTestcaseLinks.testCaseId, testCases.id))
      .where(
        and(
          eq(reqTestcaseLinks.projectId, projectId),
          eq(reqTestcaseLinks.requirementId, reqId),
          eq(testCases.projectId, projectId),
          isNull(testCases.deletedAt),
        ),
      )
      .orderBy(asc(testCases.code));
  }

  async create(
    data: {
      id: string;
      projectId: string;
      code: string;
      title: string;
      description: string;
      acceptanceCriteria: string | null;
      status: RequirementStatus;
      priority: PriorityLevel;
      version: number;
      createdBy: string;
      updatedBy: string;
    },
    tx: DbOrTx,
  ) {
    const [row] = await tx.insert(requirements).values(data).returning();
    if (!row) {
      throw new Error("Failed to insert requirement");
    }
    return row;
  }

  async createVersionSnapshot(
    data: {
      id: string;
      requirementId: string;
      projectId: string;
      versionNumber: number;
      title: string;
      description: string;
      acceptanceCriteria: string | null;
      status: RequirementStatus;
      changeSummary: string | null;
      changedBy: string;
    },
    tx: DbOrTx,
  ) {
    const [row] = await tx.insert(requirementVersions).values(data).returning();
    if (!row) {
      throw new Error("Failed to insert requirement version snapshot");
    }
    return row;
  }

  async updateWithOptimisticLock(
    projectId: string,
    reqId: string,
    expectedVersion: number,
    patch: Partial<{
      title: string;
      description: string;
      acceptanceCriteria: string | null;
      priority: PriorityLevel;
      status: RequirementStatus;
      version: number;
      updatedBy: string;
    }>,
    tx: DbOrTx,
  ) {
    const rows = await tx
      .update(requirements)
      .set({
        ...patch,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(requirements.id, reqId),
          eq(requirements.projectId, projectId),
          eq(requirements.version, expectedVersion),
          isNull(requirements.deletedAt),
        ),
      )
      .returning();
    return rows[0] ?? null;
  }

  async softDelete(projectId: string, reqId: string, updatedBy: string, tx: DbOrTx) {
    const rows = await tx
      .update(requirements)
      .set({
        deletedAt: new Date(),
        updatedBy,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(requirements.id, reqId),
          eq(requirements.projectId, projectId),
          isNull(requirements.deletedAt),
        ),
      )
      .returning();
    return rows[0] ?? null;
  }

  async flagLinkedTestCasesNeedsReview(
    projectId: string,
    reqId: string,
    updatedBy: string,
    tx: DbOrTx,
  ): Promise<Array<{ id: string; code: string }>> {
    const candidates = await tx
      .select({
        id: testCases.id,
        code: testCases.code,
      })
      .from(reqTestcaseLinks)
      .innerJoin(testCases, eq(reqTestcaseLinks.testCaseId, testCases.id))
      .where(
        and(
          eq(reqTestcaseLinks.projectId, projectId),
          eq(reqTestcaseLinks.requirementId, reqId),
          eq(testCases.projectId, projectId),
          isNull(testCases.deletedAt),
          inArray(testCases.status, ["DRAFT", "READY"]),
        ),
      );

    if (candidates.length === 0) {
      return [];
    }

    const candidateIds = candidates.map((c) => c.id);
    await tx
      .update(testCases)
      .set({
        status: "NEEDS_REVIEW",
        updatedBy,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(testCases.projectId, projectId),
          isNull(testCases.deletedAt),
          inArray(testCases.id, candidateIds),
        ),
      );

    return candidates;
  }

  async findProjectQaMemberIds(
    projectId: string,
    excludeUserId: string,
    tx: DbOrTx,
  ): Promise<string[]> {
    const rows = await tx
      .select({ userId: projectMembers.userId })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          eq(projectMembers.role, "QA"),
          ne(projectMembers.userId, excludeUserId),
        ),
      );
    return rows.map((r) => r.userId);
  }

  async insertNotifications(
    items: Array<{
      userId: string;
      projectId: string;
      type: NotificationType;
      title: string;
      metadata?: Record<string, unknown> | null;
      link: string | null;
    }>,
    tx: DbOrTx,
  ): Promise<void> {
    if (items.length === 0) return;
    await tx.insert(notifications).values(
      items.map((item) => ({
        id: uuidv7(),
        userId: item.userId,
        projectId: item.projectId,
        type: item.type,
        title: item.title,
        metadata: item.metadata ?? null,
        link: item.link,
        isRead: false,
      })),
    );
  }

  async listVersions(projectId: string, reqId: string) {
    return this.db
      .select()
      .from(requirementVersions)
      .where(
        and(
          eq(requirementVersions.projectId, projectId),
          eq(requirementVersions.requirementId, reqId),
        ),
      )
      .orderBy(desc(requirementVersions.versionNumber));
  }

  async findVersionByNumber(projectId: string, reqId: string, versionNumber: number) {
    const rows = await this.db
      .select()
      .from(requirementVersions)
      .where(
        and(
          eq(requirementVersions.projectId, projectId),
          eq(requirementVersions.requirementId, reqId),
          eq(requirementVersions.versionNumber, versionNumber),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }
}
