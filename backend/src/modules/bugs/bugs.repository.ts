import { Inject, Injectable } from "@nestjs/common";
import {
  type BugDetail,
  type BugListQuery,
  type BugSeverity,
  BugSeveritySchema,
  type BugStatus,
  BugStatusSchema,
  type BugSummary,
  type BugUserRef,
} from "@spectrace/shared";
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import { DRIZZLE_DB, type DbOrTx, type DrizzleDatabase } from "../../database/database.module.js";
import {
  bugs,
  notifications,
  projectMembers,
  reqTestcaseLinks,
  requirements,
  testCases,
  testResults,
  testRuns,
  users,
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

@Injectable()
export class BugsRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async list(projectId: string, query: BugListQuery) {
    const conditions = [eq(bugs.projectId, projectId), isNull(bugs.deletedAt)];

    if (query.q && query.q.length > 0) {
      const pattern = `%${query.q}%`;
      const searchCond = or(ilike(bugs.code, pattern), ilike(bugs.title, pattern));
      if (searchCond) conditions.push(searchCond);
    }

    const statuses = parseEnumFilter<BugStatus>(query.status, BugStatusSchema);
    if (statuses.length > 0) {
      conditions.push(inArray(bugs.status, statuses));
    }

    const severities = parseEnumFilter<BugSeverity>(query.severity, BugSeveritySchema);
    if (severities.length > 0) {
      conditions.push(inArray(bugs.severity, severities));
    }

    if (query.assigneeId) {
      conditions.push(eq(bugs.assigneeId, query.assigneeId));
    }

    const whereClause = and(...conditions);

    const sortColumns = {
      createdAt: bugs.createdAt,
      updatedAt: bugs.updatedAt,
      code: bugs.code,
      severity: bugs.severity,
      status: bugs.status,
    } as const;

    const sortColumn = sortColumns[query.sortBy] ?? bugs.updatedAt;
    const orderExpr = query.sortOrder === "asc" ? asc(sortColumn) : desc(sortColumn);
    const offset = (query.page - 1) * query.limit;

    const [totalRow] = await this.db.select({ total: count() }).from(bugs).where(whereClause);

    const rows = await this.db
      .select({
        id: bugs.id,
        projectId: bugs.projectId,
        code: bugs.code,
        title: bugs.title,
        severity: bugs.severity,
        status: bugs.status,
        version: bugs.version,
        environment: bugs.environment,
        testResultId: bugs.testResultId,
        testCaseId: bugs.testCaseId,
        testCaseCode: testCases.code,
        testRunId: testResults.testRunId,
        testRunCode: testRuns.code,
        requirementId: bugs.requirementId,
        requirementCode: requirements.code,
        reporterId: bugs.reporterId,
        assigneeId: bugs.assigneeId,
        resolvedAt: bugs.resolvedAt,
        createdAt: bugs.createdAt,
        updatedAt: bugs.updatedAt,
      })
      .from(bugs)
      .leftJoin(testCases, eq(bugs.testCaseId, testCases.id))
      .leftJoin(testResults, eq(bugs.testResultId, testResults.id))
      .leftJoin(testRuns, eq(testResults.testRunId, testRuns.id))
      .leftJoin(requirements, eq(bugs.requirementId, requirements.id))
      .where(whereClause)
      .orderBy(orderExpr, desc(bugs.createdAt))
      .limit(query.limit)
      .offset(offset);

    const userIds = new Set<string>();
    for (const r of rows) {
      userIds.add(r.reporterId);
      if (r.assigneeId) userIds.add(r.assigneeId);
    }
    const usersMap = await this.getUserRefsMap([...userIds]);

    const items: BugSummary[] = rows.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      code: r.code,
      title: r.title,
      severity: r.severity,
      status: r.status,
      version: r.version,
      environment: r.environment,
      testResultId: r.testResultId,
      testCaseId: r.testCaseId,
      testCaseCode: r.testCaseCode,
      testRunId: r.testRunId,
      testRunCode: r.testRunCode,
      requirementId: r.requirementId,
      requirementCode: r.requirementCode,
      reporter: usersMap.get(r.reporterId) ?? { id: r.reporterId, fullName: "Unknown" },
      assignee: r.assigneeId ? (usersMap.get(r.assigneeId) ?? null) : null,
      resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));

    return {
      items,
      total: Number(totalRow?.total ?? 0),
    };
  }

  private async getUserRefsMap(userIds: string[]): Promise<Map<string, BugUserRef>> {
    const map = new Map<string, BugUserRef>();
    if (userIds.length === 0) return map;

    const rows = await this.db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
      })
      .from(users)
      .where(inArray(users.id, userIds));

    for (const row of rows) {
      map.set(row.id, {
        id: row.id,
        fullName: row.fullName,
        email: row.email,
      });
    }
    return map;
  }

  async findById(projectId: string, bugId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const [row] = await executor
      .select()
      .from(bugs)
      .where(and(eq(bugs.id, bugId), eq(bugs.projectId, projectId), isNull(bugs.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  async findDetailById(projectId: string, bugId: string): Promise<BugDetail | null> {
    const [r] = await this.db
      .select({
        id: bugs.id,
        projectId: bugs.projectId,
        code: bugs.code,
        title: bugs.title,
        description: bugs.description,
        stepsToReproduce: bugs.stepsToReproduce,
        expectedResult: bugs.expectedResult,
        actualResult: bugs.actualResult,
        environment: bugs.environment,
        severity: bugs.severity,
        status: bugs.status,
        version: bugs.version,
        testResultId: bugs.testResultId,
        testCaseId: bugs.testCaseId,
        testCaseCode: testCases.code,
        testCaseTitle: testCases.title,
        testRunId: testResults.testRunId,
        testRunCode: testRuns.code,
        requirementId: bugs.requirementId,
        requirementCode: requirements.code,
        requirementTitle: requirements.title,
        reporterId: bugs.reporterId,
        assigneeId: bugs.assigneeId,
        resolvedAt: bugs.resolvedAt,
        createdAt: bugs.createdAt,
        updatedAt: bugs.updatedAt,
      })
      .from(bugs)
      .leftJoin(testCases, eq(bugs.testCaseId, testCases.id))
      .leftJoin(testResults, eq(bugs.testResultId, testResults.id))
      .leftJoin(testRuns, eq(testResults.testRunId, testRuns.id))
      .leftJoin(requirements, eq(bugs.requirementId, requirements.id))
      .where(and(eq(bugs.id, bugId), eq(bugs.projectId, projectId), isNull(bugs.deletedAt)))
      .limit(1);

    if (!r) return null;

    const userIds = [r.reporterId];
    if (r.assigneeId) userIds.push(r.assigneeId);
    const usersMap = await this.getUserRefsMap(userIds);

    return {
      id: r.id,
      projectId: r.projectId,
      code: r.code,
      title: r.title,
      description: r.description,
      stepsToReproduce: r.stepsToReproduce,
      expectedResult: r.expectedResult,
      actualResult: r.actualResult,
      environment: r.environment,
      severity: r.severity,
      status: r.status,
      version: r.version,
      testResultId: r.testResultId,
      testCaseId: r.testCaseId,
      testCaseCode: r.testCaseCode,
      testCaseTitle: r.testCaseTitle,
      testRunId: r.testRunId,
      testRunCode: r.testRunCode,
      requirementId: r.requirementId,
      requirementCode: r.requirementCode,
      requirementTitle: r.requirementTitle,
      reporter: usersMap.get(r.reporterId) ?? { id: r.reporterId, fullName: "Unknown" },
      assignee: r.assigneeId ? (usersMap.get(r.assigneeId) ?? null) : null,
      resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  async isProjectMember(projectId: string, userId: string, tx?: DbOrTx): Promise<boolean> {
    const executor = tx ?? this.db;
    const [row] = await executor
      .select({ id: projectMembers.id })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
      .limit(1);
    return Boolean(row);
  }

  async isRequirementInProject(
    projectId: string,
    requirementId: string,
    tx?: DbOrTx,
  ): Promise<boolean> {
    const executor = tx ?? this.db;
    const [row] = await executor
      .select({ id: requirements.id })
      .from(requirements)
      .where(
        and(
          eq(requirements.id, requirementId),
          eq(requirements.projectId, projectId),
          isNull(requirements.deletedAt),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async isTestCaseInProject(projectId: string, testCaseId: string, tx?: DbOrTx): Promise<boolean> {
    const executor = tx ?? this.db;
    const [row] = await executor
      .select({ id: testCases.id })
      .from(testCases)
      .where(
        and(
          eq(testCases.id, testCaseId),
          eq(testCases.projectId, projectId),
          isNull(testCases.deletedAt),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async findTestResultForBugCreation(projectId: string, resultId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const [row] = await executor
      .select({
        id: testResults.id,
        projectId: testResults.projectId,
        testRunId: testResults.testRunId,
        testCaseId: testResults.testCaseId,
        testCaseSnapshot: testResults.testCaseSnapshot,
        stepsSnapshot: testResults.stepsSnapshot,
        status: testResults.status,
        stepResults: testResults.stepResults,
        actualNotes: testResults.actualNotes,
        environment: testResults.environment,
        runCode: testRuns.code,
      })
      .from(testResults)
      .innerJoin(testRuns, eq(testResults.testRunId, testRuns.id))
      .where(
        and(
          eq(testResults.id, resultId),
          eq(testResults.projectId, projectId),
          isNull(testRuns.deletedAt),
        ),
      )
      .limit(1);

    if (!row) return null;

    const linkedReqs = await executor
      .select({ requirementId: reqTestcaseLinks.requirementId })
      .from(reqTestcaseLinks)
      .innerJoin(requirements, eq(reqTestcaseLinks.requirementId, requirements.id))
      .where(
        and(
          eq(reqTestcaseLinks.projectId, projectId),
          eq(reqTestcaseLinks.testCaseId, row.testCaseId),
          isNull(requirements.deletedAt),
        ),
      );

    return {
      ...row,
      linkedRequirementIds: linkedReqs.map((r) => r.requirementId),
    };
  }

  async createBug(
    tx: DbOrTx,
    input: {
      projectId: string;
      code: string;
      title: string;
      description: string;
      stepsToReproduce: string;
      expectedResult: string | null;
      actualResult: string | null;
      environment: string | null;
      severity: BugSeverity;
      testResultId: string | null;
      testCaseId: string | null;
      requirementId: string | null;
      reporterId: string;
      assigneeId: string | null;
    },
  ) {
    const [created] = await tx
      .insert(bugs)
      .values({
        id: uuidv7(),
        projectId: input.projectId,
        code: input.code,
        title: input.title,
        description: input.description,
        stepsToReproduce: input.stepsToReproduce,
        expectedResult: input.expectedResult,
        actualResult: input.actualResult,
        environment: input.environment,
        severity: input.severity,
        status: "OPEN",
        version: 1,
        testResultId: input.testResultId,
        testCaseId: input.testCaseId,
        requirementId: input.requirementId,
        reporterId: input.reporterId,
        assigneeId: input.assigneeId,
      })
      .returning();

    if (!created) {
      throw new Error("Failed to insert bug");
    }

    return created;
  }

  async updateWithOptimisticLock(
    tx: DbOrTx,
    projectId: string,
    bugId: string,
    expectedVersion: number,
    patch: {
      title?: string;
      description?: string;
      stepsToReproduce?: string;
      expectedResult?: string | null;
      actualResult?: string | null;
      environment?: string | null;
      severity?: BugSeverity;
      assigneeId?: string | null;
      status?: BugStatus;
      resolvedAt?: Date | null;
    },
  ) {
    const [updated] = await tx
      .update(bugs)
      .set({
        ...patch,
        version: sql`${bugs.version} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(bugs.id, bugId),
          eq(bugs.projectId, projectId),
          eq(bugs.version, expectedVersion),
          isNull(bugs.deletedAt),
        ),
      )
      .returning();

    return updated ?? null;
  }

  async insertBugAssignedNotification(
    tx: DbOrTx,
    input: {
      userId: string;
      projectId: string;
      bugId: string;
      bugCode: string;
      bugTitle: string;
    },
  ): Promise<void> {
    await tx.insert(notifications).values({
      id: uuidv7(),
      userId: input.userId,
      projectId: input.projectId,
      type: "BUG_ASSIGNED",
      title: `Assigned to ${input.bugCode}: ${input.bugTitle}`.slice(0, 255),
      metadata: { entityCode: input.bugCode, title: input.bugTitle },
      link: `/projects/${input.projectId}/bugs?drawerId=${input.bugId}`,
      isRead: false,
    });
  }

  async softDelete(tx: DbOrTx, projectId: string, bugId: string) {
    const [deleted] = await tx
      .update(bugs)
      .set({
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(bugs.id, bugId), eq(bugs.projectId, projectId), isNull(bugs.deletedAt)))
      .returning({ id: bugs.id, code: bugs.code });

    return deleted ?? null;
  }
}
