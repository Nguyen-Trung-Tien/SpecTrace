import { z } from "zod";
import {
  BugSeveritySchema,
  BugStatusSchema,
  PriorityLevelSchema,
  RequirementStatusSchema,
  TestCaseStatusSchema,
  TestResultStatusSchema,
} from "./enums.js";

export const TraceabilityFilterSchema = z.enum(["all", "uncovered", "stale", "failing"]);
export type TraceabilityFilter = z.infer<typeof TraceabilityFilterSchema>;

export const TraceabilityQuerySchema = z.object({
  filter: TraceabilityFilterSchema.default("all"),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type TraceabilityQuery = z.infer<typeof TraceabilityQuerySchema>;

export const TraceabilityExportQuerySchema = z.object({
  filter: TraceabilityFilterSchema.default("all"),
  q: z.string().trim().max(100).optional(),
});
export type TraceabilityExportQuery = z.infer<typeof TraceabilityExportQuerySchema>;

export const TraceabilityLatestResultSchema = z.object({
  id: z.string().uuid(),
  status: TestResultStatusSchema,
  testRunId: z.string().uuid(),
  testRunCode: z.string(),
  executedAt: z.string().datetime().nullable(),
});
export type TraceabilityLatestResult = z.infer<typeof TraceabilityLatestResultSchema>;

export const TraceabilityLinkedTestCaseSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  status: TestCaseStatusSchema,
  linkedReqVersion: z.number().int().min(1),
  hasVersionDrift: z.boolean(),
  latestResult: TraceabilityLatestResultSchema.nullable(),
});
export type TraceabilityLinkedTestCase = z.infer<typeof TraceabilityLinkedTestCaseSchema>;

export const TraceabilityActiveBugSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  status: BugStatusSchema,
  severity: BugSeveritySchema,
});
export type TraceabilityActiveBug = z.infer<typeof TraceabilityActiveBugSchema>;

export const TraceabilityCoverageStatusSchema = z.enum([
  "UNCOVERED",
  "STALE",
  "FAILING",
  "COVERED",
]);
export type TraceabilityCoverageStatus = z.infer<typeof TraceabilityCoverageStatusSchema>;

export const TraceabilityRowSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  status: RequirementStatusSchema,
  priority: PriorityLevelSchema,
  version: z.number().int().min(1),
  coverageStatus: TraceabilityCoverageStatusSchema,
  testCases: z.array(TraceabilityLinkedTestCaseSchema),
  activeBugs: z.array(TraceabilityActiveBugSchema),
});
export type TraceabilityRow = z.infer<typeof TraceabilityRowSchema>;

export const DashboardKpisSchema = z.object({
  totalRequirements: z.number().int().min(0),
  targetRequirements: z.number().int().min(0),
  coveredRequirements: z.number().int().min(0),
  coveragePercent: z.number().min(0).max(100),
  needsReviewTestCases: z.number().int().min(0),
  totalTestCases: z.number().int().min(0),
  latestRunCode: z.string().nullable(),
  latestRunPassRate: z.number().min(0).max(100).nullable(),
  openBugsCount: z.number().int().min(0),
  criticalOrBlockerBugsCount: z.number().int().min(0),
});
export type DashboardKpis = z.infer<typeof DashboardKpisSchema>;

export const CoverageByPriorityItemSchema = z.object({
  priority: PriorityLevelSchema,
  total: z.number().int().min(0),
  covered: z.number().int().min(0),
  uncovered: z.number().int().min(0),
});
export type CoverageByPriorityItem = z.infer<typeof CoverageByPriorityItemSchema>;

export const ExecutionTrendItemSchema = z.object({
  runCode: z.string(),
  runName: z.string(),
  pass: z.number().int().min(0),
  fail: z.number().int().min(0),
  blocked: z.number().int().min(0),
  untested: z.number().int().min(0),
  passRate: z.number().min(0).max(100),
});
export type ExecutionTrendItem = z.infer<typeof ExecutionTrendItemSchema>;

export const BugsBySeverityItemSchema = z.object({
  severity: BugSeveritySchema,
  openCount: z.number().int().min(0),
  totalCount: z.number().int().min(0),
});
export type BugsBySeverityItem = z.infer<typeof BugsBySeverityItemSchema>;

export const DashboardMetricsSchema = z.object({
  kpis: DashboardKpisSchema,
  coverageByPriority: z.array(CoverageByPriorityItemSchema),
  executionTrend: z.array(ExecutionTrendItemSchema),
  bugsBySeverity: z.array(BugsBySeverityItemSchema),
});
export type DashboardMetrics = z.infer<typeof DashboardMetricsSchema>;
