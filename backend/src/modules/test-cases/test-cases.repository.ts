import { Inject, Injectable } from "@nestjs/common";
import {
  type LinkedRequirementSummary,
  type PriorityLevel,
  PriorityLevelSchema,
  type TestCaseListQuery,
  type TestCaseStatus,
  TestCaseStatusSchema,
  type TestStep,
} from "@spectrace/shared";
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import { DRIZZLE_DB, type DbOrTx, type DrizzleDatabase } from "../../database/database.module.js";
import { reqTestcaseLinks, requirements, testCases } from "../../database/schema/index.js";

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

@Injectable()
export class TestCasesRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async list(projectId: string, query: TestCaseListQuery) {
    const conditions = [eq(testCases.projectId, projectId), isNull(testCases.deletedAt)];

    if (query.q && query.q.length > 0) {
      const pattern = `%${query.q}%`;
      const searchCond = or(ilike(testCases.code, pattern), ilike(testCases.title, pattern));
      if (searchCond) conditions.push(searchCond);
    }

    const statuses = parseEnumFilter<TestCaseStatus>(query.status, TestCaseStatusSchema);
    if (statuses.length > 0) {
      conditions.push(inArray(testCases.status, statuses));
    }

    const priorities = parseEnumFilter<PriorityLevel>(query.priority, PriorityLevelSchema);
    if (priorities.length > 0) {
      conditions.push(inArray(testCases.priority, priorities));
    }

    const whereClause = and(...conditions);

    const sortColumns = {
      createdAt: testCases.createdAt,
      updatedAt: testCases.updatedAt,
      code: testCases.code,
      priority: testCases.priority,
      status: testCases.status,
    } as const;

    const sortColumn = sortColumns[query.sortBy] ?? testCases.updatedAt;
    const orderExpr = query.sortOrder === "asc" ? asc(sortColumn) : desc(sortColumn);
    const offset = (query.page - 1) * query.limit;

    const [totalRow] = await this.db.select({ total: count() }).from(testCases).where(whereClause);

    const rows = await this.db
      .select()
      .from(testCases)
      .where(whereClause)
      .orderBy(orderExpr, desc(testCases.id))
      .limit(query.limit)
      .offset(offset);

    const tcIds = rows.map((r) => r.id);
    const linkCountMap = new Map<string, number>();

    if (tcIds.length > 0) {
      const counts = await this.db
        .select({
          testCaseId: reqTestcaseLinks.testCaseId,
          linkedCount: count(requirements.id),
        })
        .from(reqTestcaseLinks)
        .innerJoin(requirements, eq(reqTestcaseLinks.requirementId, requirements.id))
        .where(
          and(
            eq(reqTestcaseLinks.projectId, projectId),
            inArray(reqTestcaseLinks.testCaseId, tcIds),
            isNull(requirements.deletedAt),
          ),
        )
        .groupBy(reqTestcaseLinks.testCaseId);

      for (const c of counts) {
        linkCountMap.set(c.testCaseId, Number(c.linkedCount));
      }
    }

    return {
      rows,
      linkCountMap,
      total: Number(totalRow?.total ?? 0),
    };
  }

  async findById(projectId: string, tcId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const rows = await executor
      .select()
      .from(testCases)
      .where(
        and(
          eq(testCases.id, tcId),
          eq(testCases.projectId, projectId),
          isNull(testCases.deletedAt),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async findLinkedRequirements(
    projectId: string,
    tcId: string,
    tx?: DbOrTx,
  ): Promise<LinkedRequirementSummary[]> {
    const executor = tx ?? this.db;
    const rows = await executor
      .select({
        id: requirements.id,
        code: requirements.code,
        title: requirements.title,
        status: requirements.status,
        linkedReqVersion: reqTestcaseLinks.linkedReqVersion,
        currentReqVersion: requirements.version,
      })
      .from(reqTestcaseLinks)
      .innerJoin(requirements, eq(reqTestcaseLinks.requirementId, requirements.id))
      .where(
        and(
          eq(reqTestcaseLinks.projectId, projectId),
          eq(reqTestcaseLinks.testCaseId, tcId),
          eq(requirements.projectId, projectId),
          isNull(requirements.deletedAt),
        ),
      )
      .orderBy(asc(requirements.code));

    return rows.map((row) => ({
      ...row,
      hasVersionDrift: row.linkedReqVersion < row.currentReqVersion,
    }));
  }

  async findActiveRequirementsByIds(projectId: string, reqIds: string[], tx?: DbOrTx) {
    if (reqIds.length === 0) return [];
    const executor = tx ?? this.db;
    return executor
      .select({ id: requirements.id, version: requirements.version })
      .from(requirements)
      .where(
        and(
          eq(requirements.projectId, projectId),
          inArray(requirements.id, reqIds),
          isNull(requirements.deletedAt),
        ),
      );
  }

  async create(
    data: {
      id: string;
      projectId: string;
      code: string;
      title: string;
      preconditions: string | null;
      steps: TestStep[];
      status: TestCaseStatus;
      priority: PriorityLevel;
      version: number;
      createdBy: string;
      updatedBy: string;
    },
    tx: DbOrTx,
  ) {
    const [row] = await tx.insert(testCases).values(data).returning();
    if (!row) {
      throw new Error("Failed to insert test case");
    }
    return row;
  }

  async updateWithOptimisticLock(
    projectId: string,
    tcId: string,
    expectedVersion: number,
    patch: Partial<{
      title: string;
      preconditions: string | null;
      steps: TestStep[];
      status: TestCaseStatus;
      priority: PriorityLevel;
      version: number;
      updatedBy: string;
    }>,
    tx: DbOrTx,
  ) {
    const rows = await tx
      .update(testCases)
      .set({
        ...patch,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(testCases.id, tcId),
          eq(testCases.projectId, projectId),
          eq(testCases.version, expectedVersion),
          isNull(testCases.deletedAt),
        ),
      )
      .returning();
    return rows[0] ?? null;
  }

  async softDelete(projectId: string, tcId: string, updatedBy: string, tx: DbOrTx) {
    const rows = await tx
      .update(testCases)
      .set({
        deletedAt: new Date(),
        updatedBy,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(testCases.id, tcId),
          eq(testCases.projectId, projectId),
          isNull(testCases.deletedAt),
        ),
      )
      .returning();
    return rows[0] ?? null;
  }

  async findLink(projectId: string, tcId: string, reqId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const rows = await executor
      .select()
      .from(reqTestcaseLinks)
      .where(
        and(
          eq(reqTestcaseLinks.projectId, projectId),
          eq(reqTestcaseLinks.testCaseId, tcId),
          eq(reqTestcaseLinks.requirementId, reqId),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async createLinksBatch(
    items: Array<{
      projectId: string;
      requirementId: string;
      testCaseId: string;
      linkedReqVersion: number;
      linkedBy: string;
    }>,
    tx: DbOrTx,
  ) {
    if (items.length === 0) return [];
    return tx
      .insert(reqTestcaseLinks)
      .values(
        items.map((item) => ({
          id: uuidv7(),
          ...item,
        })),
      )
      .returning();
  }

  async deleteLink(projectId: string, tcId: string, reqId: string, tx: DbOrTx) {
    const rows = await tx
      .delete(reqTestcaseLinks)
      .where(
        and(
          eq(reqTestcaseLinks.projectId, projectId),
          eq(reqTestcaseLinks.testCaseId, tcId),
          eq(reqTestcaseLinks.requirementId, reqId),
        ),
      )
      .returning();
    return rows[0] ?? null;
  }

  async acknowledgeReviewStatus(projectId: string, tcId: string, updatedBy: string, tx: DbOrTx) {
    const rows = await tx
      .update(testCases)
      .set({
        status: "READY",
        version: sql`${testCases.version} + 1`,
        updatedBy,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(testCases.id, tcId),
          eq(testCases.projectId, projectId),
          eq(testCases.status, "NEEDS_REVIEW"),
          isNull(testCases.deletedAt),
        ),
      )
      .returning();
    return rows[0] ?? null;
  }

  async syncLinkedReqVersions(projectId: string, tcId: string, tx: DbOrTx): Promise<void> {
    await tx.execute(sql`
      UPDATE req_testcase_links l
      SET linked_req_version = r.version,
          updated_at = NOW()
      FROM requirements r
      WHERE l.requirement_id = r.id
        AND l.project_id = ${projectId}
        AND l.test_case_id = ${tcId}
        AND r.project_id = ${projectId}
        AND r.deleted_at IS NULL
    `);
  }
}
