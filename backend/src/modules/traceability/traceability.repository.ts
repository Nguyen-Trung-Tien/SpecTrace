import { Inject, Injectable } from "@nestjs/common";
import type {
  BugSeverity,
  BugStatus,
  BugsBySeverityItem,
  CoverageByPriorityItem,
  DashboardMetrics,
  ExecutionTrendItem,
  PriorityLevel,
  RequirementStatus,
  TestCaseStatus,
  TestResultStatus,
  TraceabilityActiveBug,
  TraceabilityCoverageStatus,
  TraceabilityLinkedTestCase,
  TraceabilityRow,
} from "@spectrace/shared";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { DRIZZLE_DB, type DrizzleDatabase } from "../../database/database.module.js";
import {
  bugs,
  reqTestcaseLinks,
  requirements,
  testCases,
  testResults,
  testRuns,
} from "../../database/schema/index.js";

const ACTIVE_BUG_STATUSES: BugStatus[] = ["OPEN", "IN_PROGRESS", "REOPENED", "FIXED"];
const PRIORITY_ORDER: PriorityLevel[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
const SEVERITY_ORDER: BugSeverity[] = ["BLOCKER", "CRITICAL", "MAJOR", "MINOR", "TRIVIAL"];

@Injectable()
export class TraceabilityRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async getMatrixRows(projectId: string, q?: string): Promise<TraceabilityRow[]> {
    const reqConditions = [eq(requirements.projectId, projectId), isNull(requirements.deletedAt)];
    if (q && q.trim().length > 0) {
      const pattern = `%${q.trim()}%`;
      const searchCond = or(ilike(requirements.code, pattern), ilike(requirements.title, pattern));
      if (searchCond) {
        reqConditions.push(searchCond);
      }
    }

    const reqRows = await this.db
      .select({
        id: requirements.id,
        code: requirements.code,
        title: requirements.title,
        status: requirements.status,
        priority: requirements.priority,
        version: requirements.version,
      })
      .from(requirements)
      .where(and(...reqConditions))
      .orderBy(asc(requirements.code));

    if (reqRows.length === 0) {
      return [];
    }

    const reqIds = reqRows.map((r) => r.id);

    const linkRows = await this.db
      .select({
        requirementId: reqTestcaseLinks.requirementId,
        linkedReqVersion: reqTestcaseLinks.linkedReqVersion,
        testCaseId: testCases.id,
        testCaseCode: testCases.code,
        testCaseTitle: testCases.title,
        testCaseStatus: testCases.status,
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
      .orderBy(asc(testCases.code));

    const testCaseIds = Array.from(new Set(linkRows.map((l) => l.testCaseId)));

    const latestResultByTcId = new Map<
      string,
      {
        id: string;
        status: TestResultStatus;
        testRunId: string;
        testRunCode: string;
        executedAt: string | null;
      }
    >();

    if (testCaseIds.length > 0) {
      const latestResultRows = await this.db
        .selectDistinctOn([testResults.testCaseId], {
          id: testResults.id,
          testCaseId: testResults.testCaseId,
          status: testResults.status,
          testRunId: testResults.testRunId,
          testRunCode: testRuns.code,
          executedAt: testResults.executedAt,
        })
        .from(testResults)
        .innerJoin(testRuns, eq(testResults.testRunId, testRuns.id))
        .where(
          and(
            eq(testResults.projectId, projectId),
            inArray(testResults.testCaseId, testCaseIds),
            isNull(testRuns.deletedAt),
          ),
        )
        .orderBy(testResults.testCaseId, desc(testResults.executedAt), desc(testResults.createdAt));

      for (const row of latestResultRows) {
        latestResultByTcId.set(row.testCaseId, {
          id: row.id,
          status: row.status,
          testRunId: row.testRunId,
          testRunCode: row.testRunCode,
          executedAt: row.executedAt ? row.executedAt.toISOString() : null,
        });
      }
    }

    const bugConditions = [
      eq(bugs.projectId, projectId),
      isNull(bugs.deletedAt),
      inArray(bugs.status, ACTIVE_BUG_STATUSES),
    ];

    const bugMatchOr =
      testCaseIds.length > 0
        ? or(inArray(bugs.requirementId, reqIds), inArray(bugs.testCaseId, testCaseIds))
        : inArray(bugs.requirementId, reqIds);

    const activeBugRows = bugMatchOr
      ? await this.db
          .select({
            id: bugs.id,
            code: bugs.code,
            title: bugs.title,
            status: bugs.status,
            severity: bugs.severity,
            requirementId: bugs.requirementId,
            testCaseId: bugs.testCaseId,
          })
          .from(bugs)
          .where(and(...bugConditions, bugMatchOr))
          .orderBy(desc(bugs.createdAt))
      : [];

    const linksByReqId = new Map<string, typeof linkRows>();
    const reqIdsByTcId = new Map<string, Set<string>>();

    for (const link of linkRows) {
      const list = linksByReqId.get(link.requirementId) ?? [];
      list.push(link);
      linksByReqId.set(link.requirementId, list);

      const tcSet = reqIdsByTcId.get(link.testCaseId) ?? new Set<string>();
      tcSet.add(link.requirementId);
      reqIdsByTcId.set(link.testCaseId, tcSet);
    }

    const bugsByReqId = new Map<string, Map<string, TraceabilityActiveBug>>();
    const addBugToReq = (reqId: string, bug: TraceabilityActiveBug) => {
      let map = bugsByReqId.get(reqId);
      if (!map) {
        map = new Map<string, TraceabilityActiveBug>();
        bugsByReqId.set(reqId, map);
      }
      map.set(bug.id, bug);
    };

    for (const bugRow of activeBugRows) {
      const bugItem: TraceabilityActiveBug = {
        id: bugRow.id,
        code: bugRow.code,
        title: bugRow.title,
        status: bugRow.status,
        severity: bugRow.severity,
      };
      if (bugRow.requirementId) {
        addBugToReq(bugRow.requirementId, bugItem);
      }
      if (bugRow.testCaseId) {
        const linkedReqs = reqIdsByTcId.get(bugRow.testCaseId);
        if (linkedReqs) {
          for (const linkedReqId of linkedReqs) {
            addBugToReq(linkedReqId, bugItem);
          }
        }
      }
    }

    return reqRows.map((req) => {
      const reqLinks = linksByReqId.get(req.id) ?? [];
      const linkedTestCases: TraceabilityLinkedTestCase[] = reqLinks.map((link) => ({
        id: link.testCaseId,
        code: link.testCaseCode,
        title: link.testCaseTitle,
        status: link.testCaseStatus as TestCaseStatus,
        linkedReqVersion: link.linkedReqVersion,
        hasVersionDrift: link.linkedReqVersion < req.version,
        latestResult: latestResultByTcId.get(link.testCaseId) ?? null,
      }));

      const activeBugs = Array.from(bugsByReqId.get(req.id)?.values() ?? []);

      const hasFailingResult = linkedTestCases.some(
        (tc) => tc.latestResult?.status === "FAIL" || tc.latestResult?.status === "BLOCKED",
      );
      const hasStale = linkedTestCases.some(
        (tc) => tc.status === "NEEDS_REVIEW" || tc.hasVersionDrift,
      );

      let coverageStatus: TraceabilityCoverageStatus = "COVERED";
      if (linkedTestCases.length === 0) {
        coverageStatus = "UNCOVERED";
      } else if (activeBugs.length > 0 || hasFailingResult) {
        coverageStatus = "FAILING";
      } else if (hasStale) {
        coverageStatus = "STALE";
      }

      return {
        id: req.id,
        code: req.code,
        title: req.title,
        status: req.status as RequirementStatus,
        priority: req.priority as PriorityLevel,
        version: req.version,
        coverageStatus,
        testCases: linkedTestCases,
        activeBugs,
      };
    });
  }

  async getDashboardMetrics(projectId: string): Promise<DashboardMetrics> {
    const [reqPriorityRows, tcCountRows, recentRunRows, bugSeverityRows] = await Promise.all([
      this.db
        .select({
          priority: requirements.priority,
          total: sql<number>`count(*)::int`,
          targetCount: sql<number>`count(*) filter (where ${requirements.status} in ('APPROVED', 'REVIEW'))::int`,
          coveredTargetCount: sql<number>`count(*) filter (where ${requirements.status} in ('APPROVED', 'REVIEW') and exists (select 1 from req_testcase_links rtl inner join test_cases tc on tc.id = rtl.test_case_id where rtl.requirement_id = "requirements"."id" and tc.deleted_at is null))::int`,
          coveredAnyCount: sql<number>`count(*) filter (where exists (select 1 from req_testcase_links rtl inner join test_cases tc on tc.id = rtl.test_case_id where rtl.requirement_id = "requirements"."id" and tc.deleted_at is null))::int`,
        })
        .from(requirements)
        .where(and(eq(requirements.projectId, projectId), isNull(requirements.deletedAt)))
        .groupBy(requirements.priority),

      this.db
        .select({
          total: sql<number>`count(*)::int`,
          needsReview: sql<number>`count(*) filter (where ${testCases.status} = 'NEEDS_REVIEW')::int`,
        })
        .from(testCases)
        .where(and(eq(testCases.projectId, projectId), isNull(testCases.deletedAt))),

      this.db
        .select({
          id: testRuns.id,
          code: testRuns.code,
          name: testRuns.name,
          createdAt: testRuns.createdAt,
        })
        .from(testRuns)
        .where(and(eq(testRuns.projectId, projectId), isNull(testRuns.deletedAt)))
        .orderBy(desc(testRuns.createdAt))
        .limit(6),

      this.db
        .select({
          severity: bugs.severity,
          totalCount: sql<number>`count(*)::int`,
          openCount: sql<number>`count(*) filter (where ${bugs.status} in ('OPEN', 'IN_PROGRESS', 'REOPENED', 'FIXED'))::int`,
        })
        .from(bugs)
        .where(and(eq(bugs.projectId, projectId), isNull(bugs.deletedAt)))
        .groupBy(bugs.severity),
    ]);

    let totalRequirements = 0;
    let targetRequirements = 0;
    let coveredRequirements = 0;

    const priorityMap = new Map(reqPriorityRows.map((r) => [r.priority, r]));
    const coverageByPriority: CoverageByPriorityItem[] = PRIORITY_ORDER.map((priority) => {
      const row = priorityMap.get(priority);
      const total = row?.total ?? 0;
      const covered = row?.coveredAnyCount ?? 0;
      totalRequirements += total;
      targetRequirements += row?.targetCount ?? 0;
      coveredRequirements += row?.coveredTargetCount ?? 0;
      return {
        priority,
        total,
        covered,
        uncovered: Math.max(0, total - covered),
      };
    });

    const coveragePercent =
      targetRequirements > 0 ? Math.round((coveredRequirements / targetRequirements) * 100) : 0;

    const recentRunIds = recentRunRows.map((r) => r.id);
    const runStatsMap = new Map<
      string,
      { pass: number; fail: number; blocked: number; untested: number }
    >();

    if (recentRunIds.length > 0) {
      const runAggRows = await this.db
        .select({
          testRunId: testResults.testRunId,
          pass: sql<number>`count(*) filter (where ${testResults.status} = 'PASS')::int`,
          fail: sql<number>`count(*) filter (where ${testResults.status} = 'FAIL')::int`,
          blocked: sql<number>`count(*) filter (where ${testResults.status} = 'BLOCKED')::int`,
          untested: sql<number>`count(*) filter (where ${testResults.status} in ('UNTESTED', 'SKIPPED'))::int`,
        })
        .from(testResults)
        .where(
          and(eq(testResults.projectId, projectId), inArray(testResults.testRunId, recentRunIds)),
        )
        .groupBy(testResults.testRunId);

      for (const agg of runAggRows) {
        runStatsMap.set(agg.testRunId, {
          pass: agg.pass,
          fail: agg.fail,
          blocked: agg.blocked,
          untested: agg.untested,
        });
      }
    }

    const executionTrend: ExecutionTrendItem[] = [...recentRunRows].reverse().map((run) => {
      const counts = runStatsMap.get(run.id) ?? { pass: 0, fail: 0, blocked: 0, untested: 0 };
      const executed = counts.pass + counts.fail + counts.blocked;
      const passRate = executed > 0 ? Math.round((counts.pass / executed) * 100) : 0;
      return {
        runCode: run.code,
        runName: run.name,
        pass: counts.pass,
        fail: counts.fail,
        blocked: counts.blocked,
        untested: counts.untested,
        passRate,
      };
    });

    const latestRun = recentRunRows[0] ?? null;
    const latestRunTrend = executionTrend[executionTrend.length - 1] ?? null;

    const severityMap = new Map(bugSeverityRows.map((b) => [b.severity, b]));
    let openBugsCount = 0;
    let criticalOrBlockerBugsCount = 0;

    const bugsBySeverity: BugsBySeverityItem[] = SEVERITY_ORDER.map((severity) => {
      const row = severityMap.get(severity);
      const openCount = row?.openCount ?? 0;
      const totalCount = row?.totalCount ?? 0;
      openBugsCount += openCount;
      if (severity === "BLOCKER" || severity === "CRITICAL") {
        criticalOrBlockerBugsCount += openCount;
      }
      return {
        severity,
        openCount,
        totalCount,
      };
    });

    return {
      kpis: {
        totalRequirements,
        targetRequirements,
        coveredRequirements,
        coveragePercent,
        needsReviewTestCases: tcCountRows[0]?.needsReview ?? 0,
        totalTestCases: tcCountRows[0]?.total ?? 0,
        latestRunCode: latestRun?.code ?? null,
        latestRunPassRate: latestRunTrend ? latestRunTrend.passRate : null,
        openBugsCount,
        criticalOrBlockerBugsCount,
      },
      coverageByPriority,
      executionTrend,
      bugsBySeverity,
    };
  }
}
