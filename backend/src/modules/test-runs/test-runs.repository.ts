import { Inject, Injectable } from "@nestjs/common";
import {
  type StepResult,
  type TestCaseSnapshot,
  type TestResultItem,
  type TestResultLinkedBug,
  type TestResultStatus,
  type TestRunCounts,
  type TestRunDetail,
  type TestRunListQuery,
  type TestRunStatus,
  TestRunStatusSchema,
  type TestRunSummary,
  type TestStep,
} from "@spectrace/shared";
import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, or } from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import { DRIZZLE_DB, type DbOrTx, type DrizzleDatabase } from "../../database/database.module.js";
import { bugs, testCases, testResults, testRuns, users } from "../../database/schema/index.js";

function parseStatusFilter(raw: string | undefined): TestRunStatus[] {
  if (!raw) return [];
  const result: TestRunStatus[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const parsed = TestRunStatusSchema.safeParse(trimmed);
    if (parsed.success) {
      result.push(parsed.data);
    }
  }
  return result;
}

function emptyCounts(): TestRunCounts {
  return {
    total: 0,
    untested: 0,
    pass: 0,
    fail: 0,
    blocked: 0,
    skipped: 0,
  };
}

@Injectable()
export class TestRunsRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async list(projectId: string, query: TestRunListQuery) {
    const conditions = [eq(testRuns.projectId, projectId), isNull(testRuns.deletedAt)];

    if (query.q && query.q.length > 0) {
      const pattern = `%${query.q}%`;
      const searchCond = or(ilike(testRuns.code, pattern), ilike(testRuns.name, pattern));
      if (searchCond) conditions.push(searchCond);
    }

    const statuses = parseStatusFilter(query.status);
    if (statuses.length > 0) {
      conditions.push(inArray(testRuns.status, statuses));
    }

    const whereClause = and(...conditions);

    const sortColumns = {
      createdAt: testRuns.createdAt,
      updatedAt: testRuns.updatedAt,
      code: testRuns.code,
      status: testRuns.status,
      name: testRuns.name,
    } as const;

    const sortColumn = sortColumns[query.sortBy] ?? testRuns.updatedAt;
    const orderExpr = query.sortOrder === "asc" ? asc(sortColumn) : desc(sortColumn);
    const offset = (query.page - 1) * query.limit;

    const [totalRow] = await this.db.select({ total: count() }).from(testRuns).where(whereClause);

    const rows = await this.db
      .select({
        id: testRuns.id,
        projectId: testRuns.projectId,
        code: testRuns.code,
        name: testRuns.name,
        description: testRuns.description,
        status: testRuns.status,
        environment: testRuns.environment,
        createdById: testRuns.createdBy,
        createdByName: users.fullName,
        startedAt: testRuns.startedAt,
        completedAt: testRuns.completedAt,
        createdAt: testRuns.createdAt,
        updatedAt: testRuns.updatedAt,
      })
      .from(testRuns)
      .innerJoin(users, eq(testRuns.createdBy, users.id))
      .where(whereClause)
      .orderBy(orderExpr, desc(testRuns.createdAt))
      .limit(query.limit)
      .offset(offset);

    const runIds = rows.map((r) => r.id);
    const countsByRunId = await this.getCountsByRunIds(projectId, runIds);

    const items: TestRunSummary[] = rows.map((row) => ({
      id: row.id,
      projectId: row.projectId,
      code: row.code,
      name: row.name,
      description: row.description,
      status: row.status,
      environment: row.environment,
      createdBy: {
        id: row.createdById,
        fullName: row.createdByName,
      },
      startedAt: row.startedAt ? row.startedAt.toISOString() : null,
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      counts: countsByRunId.get(row.id) ?? emptyCounts(),
    }));

    return {
      items,
      total: Number(totalRow?.total ?? 0),
    };
  }

  private async getCountsByRunIds(
    projectId: string,
    runIds: string[],
  ): Promise<Map<string, TestRunCounts>> {
    const map = new Map<string, TestRunCounts>();
    if (runIds.length === 0) return map;

    const grouped = await this.db
      .select({
        testRunId: testResults.testRunId,
        status: testResults.status,
        cnt: count(),
      })
      .from(testResults)
      .where(and(eq(testResults.projectId, projectId), inArray(testResults.testRunId, runIds)))
      .groupBy(testResults.testRunId, testResults.status);

    for (const row of grouped) {
      const current = map.get(row.testRunId) ?? emptyCounts();
      const n = Number(row.cnt);
      current.total += n;
      if (row.status === "UNTESTED") current.untested += n;
      else if (row.status === "PASS") current.pass += n;
      else if (row.status === "FAIL") current.fail += n;
      else if (row.status === "BLOCKED") current.blocked += n;
      else if (row.status === "SKIPPED") current.skipped += n;
      map.set(row.testRunId, current);
    }

    return map;
  }

  async findValidTestCasesForRun(projectId: string, testCaseIds: string[], tx?: DbOrTx) {
    const executor = tx ?? this.db;
    if (testCaseIds.length === 0) return [];

    return executor
      .select({
        id: testCases.id,
        code: testCases.code,
        title: testCases.title,
        preconditions: testCases.preconditions,
        steps: testCases.steps,
      })
      .from(testCases)
      .where(
        and(
          eq(testCases.projectId, projectId),
          inArray(testCases.id, testCaseIds),
          isNull(testCases.deletedAt),
          ne(testCases.status, "DEPRECATED"),
        ),
      );
  }

  async createWithResults(
    tx: DbOrTx,
    input: {
      projectId: string;
      code: string;
      name: string;
      description: string | null;
      environment: string | null;
      createdBy: string;
      snapshots: Array<{
        testCaseId: string;
        snapshot: TestCaseSnapshot;
      }>;
    },
  ) {
    const runId = uuidv7();
    const [createdRun] = await tx
      .insert(testRuns)
      .values({
        id: runId,
        projectId: input.projectId,
        code: input.code,
        name: input.name,
        description: input.description,
        status: "PLANNED",
        environment: input.environment,
        createdBy: input.createdBy,
      })
      .returning();

    if (!createdRun) {
      throw new Error("Failed to insert test run");
    }

    if (input.snapshots.length > 0) {
      await tx.insert(testResults).values(
        input.snapshots.map((item) => ({
          id: uuidv7(),
          projectId: input.projectId,
          testRunId: runId,
          testCaseId: item.testCaseId,
          testCaseSnapshot: item.snapshot,
          stepsSnapshot: [],
          status: "UNTESTED" as const,
          stepResults: [],
          environment: input.environment,
        })),
      );
    }

    return createdRun;
  }

  async findById(projectId: string, runId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const [row] = await executor
      .select({
        id: testRuns.id,
        projectId: testRuns.projectId,
        code: testRuns.code,
        name: testRuns.name,
        description: testRuns.description,
        status: testRuns.status,
        environment: testRuns.environment,
        createdById: testRuns.createdBy,
        createdByName: users.fullName,
        startedAt: testRuns.startedAt,
        completedAt: testRuns.completedAt,
        createdAt: testRuns.createdAt,
        updatedAt: testRuns.updatedAt,
      })
      .from(testRuns)
      .innerJoin(users, eq(testRuns.createdBy, users.id))
      .where(
        and(eq(testRuns.id, runId), eq(testRuns.projectId, projectId), isNull(testRuns.deletedAt)),
      )
      .limit(1);

    return row ?? null;
  }

  async findDetailById(projectId: string, runId: string): Promise<TestRunDetail | null> {
    const run = await this.findById(projectId, runId);
    if (!run) return null;

    const resultRows = await this.db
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
        executedById: testResults.executedBy,
        executedByName: users.fullName,
        executedAt: testResults.executedAt,
        createdAt: testResults.createdAt,
        updatedAt: testResults.updatedAt,
      })
      .from(testResults)
      .leftJoin(users, eq(testResults.executedBy, users.id))
      .where(and(eq(testResults.projectId, projectId), eq(testResults.testRunId, runId)))
      .orderBy(asc(testResults.createdAt));

    const resultIds = resultRows.map((r) => r.id);
    const linkedBugsByResult = new Map<string, TestResultLinkedBug[]>();

    if (resultIds.length > 0) {
      const bugRows = await this.db
        .select({
          id: bugs.id,
          code: bugs.code,
          title: bugs.title,
          status: bugs.status,
          severity: bugs.severity,
          testResultId: bugs.testResultId,
        })
        .from(bugs)
        .where(
          and(
            eq(bugs.projectId, projectId),
            inArray(bugs.testResultId, resultIds),
            isNull(bugs.deletedAt),
          ),
        )
        .orderBy(desc(bugs.createdAt));

      for (const b of bugRows) {
        if (!b.testResultId) continue;
        const list = linkedBugsByResult.get(b.testResultId) ?? [];
        list.push({
          id: b.id,
          code: b.code,
          title: b.title,
          status: b.status,
          severity: b.severity,
        });
        linkedBugsByResult.set(b.testResultId, list);
      }
    }

    const counts = emptyCounts();
    const results: TestResultItem[] = resultRows.map((row) => {
      counts.total += 1;
      if (row.status === "UNTESTED") counts.untested += 1;
      else if (row.status === "PASS") counts.pass += 1;
      else if (row.status === "FAIL") counts.fail += 1;
      else if (row.status === "BLOCKED") counts.blocked += 1;
      else if (row.status === "SKIPPED") counts.skipped += 1;

      return {
        id: row.id,
        projectId: row.projectId,
        testRunId: row.testRunId,
        testCaseId: row.testCaseId,
        testCaseSnapshot: {
          code: row.testCaseSnapshot.code,
          title: row.testCaseSnapshot.title,
          preconditions: row.testCaseSnapshot.preconditions,
          steps: row.testCaseSnapshot.steps,
        },
        stepsSnapshot: row.stepsSnapshot,
        status: row.status,
        stepResults: row.stepResults.map((sr) => ({
          stepId: sr.stepId,
          status: sr.status,
          actualResult: sr.actualResult,
        })),
        actualNotes: row.actualNotes,
        environment: row.environment,
        executedBy:
          row.executedById && row.executedByName
            ? { id: row.executedById, fullName: row.executedByName }
            : null,
        executedAt: row.executedAt ? row.executedAt.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        linkedBugs: linkedBugsByResult.get(row.id) ?? [],
      };
    });

    return {
      id: run.id,
      projectId: run.projectId,
      code: run.code,
      name: run.name,
      description: run.description,
      status: run.status,
      environment: run.environment,
      createdBy: {
        id: run.createdById,
        fullName: run.createdByName,
      },
      startedAt: run.startedAt ? run.startedAt.toISOString() : null,
      completedAt: run.completedAt ? run.completedAt.toISOString() : null,
      createdAt: run.createdAt.toISOString(),
      updatedAt: run.updatedAt.toISOString(),
      counts,
      results,
    };
  }

  async updateRun(
    tx: DbOrTx,
    projectId: string,
    runId: string,
    patch: {
      name?: string;
      description?: string | null;
      environment?: string | null;
      status?: TestRunStatus;
      startedAt?: Date;
      completedAt?: Date;
    },
  ) {
    const [updated] = await tx
      .update(testRuns)
      .set({
        ...patch,
        updatedAt: new Date(),
      })
      .where(
        and(eq(testRuns.id, runId), eq(testRuns.projectId, projectId), isNull(testRuns.deletedAt)),
      )
      .returning();

    return updated ?? null;
  }

  async softDelete(tx: DbOrTx, projectId: string, runId: string) {
    const [deleted] = await tx
      .update(testRuns)
      .set({
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(eq(testRuns.id, runId), eq(testRuns.projectId, projectId), isNull(testRuns.deletedAt)),
      )
      .returning({ id: testRuns.id, code: testRuns.code });

    return deleted ?? null;
  }

  async findResultById(projectId: string, resultId: string, tx?: DbOrTx) {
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
        executedBy: testResults.executedBy,
        executedAt: testResults.executedAt,
        runStatus: testRuns.status,
        runCode: testRuns.code,
        runStartedAt: testRuns.startedAt,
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

    return row ?? null;
  }

  async updateResult(
    tx: DbOrTx,
    projectId: string,
    resultId: string,
    input: {
      status: TestResultStatus;
      stepResults: StepResult[];
      stepsSnapshot: TestStep[];
      actualNotes: string | null;
      environment: string | null;
      executedBy: string;
      executedAt: Date;
    },
  ) {
    const [updated] = await tx
      .update(testResults)
      .set({
        status: input.status,
        stepResults: input.stepResults.map((sr) => ({
          stepId: sr.stepId,
          status: sr.status,
          actualResult: sr.actualResult ?? null,
        })),
        stepsSnapshot: input.stepsSnapshot,
        actualNotes: input.actualNotes,
        environment: input.environment,
        executedBy: input.executedBy,
        executedAt: input.executedAt,
        updatedAt: new Date(),
      })
      .where(and(eq(testResults.id, resultId), eq(testResults.projectId, projectId)))
      .returning();

    return updated ?? null;
  }
}
