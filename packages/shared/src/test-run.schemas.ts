import { z } from "zod";
import { TestResultStatusSchema, TestRunStatusSchema } from "./enums.js";
import { SortOrderSchema } from "./requirement.schemas.js";
import { TestStepSchema } from "./test-case.schemas.js";

export const StepResultSchema = z.object({
  stepId: z.string().uuid(),
  status: TestResultStatusSchema,
  actualResult: z.string().max(4000).nullable().optional(),
});
export type StepResult = z.infer<typeof StepResultSchema>;

export const TestCaseSnapshotSchema = z.object({
  code: z.string(),
  title: z.string(),
  preconditions: z.string().nullable(),
  steps: z.array(TestStepSchema),
});
export type TestCaseSnapshot = z.infer<typeof TestCaseSnapshotSchema>;

export const TestRunSortBySchema = z.enum(["createdAt", "updatedAt", "code", "status", "name"]);
export type TestRunSortBy = z.infer<typeof TestRunSortBySchema>;

export const TestRunListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().optional(),
  sortBy: TestRunSortBySchema.default("updatedAt"),
  sortOrder: SortOrderSchema.default("desc"),
});
export type TestRunListQuery = z.infer<typeof TestRunListQuerySchema>;

export const CreateTestRunSchema = z.object({
  name: z.string().trim().min(2).max(255),
  description: z.string().max(10000).nullable().optional(),
  environment: z.string().trim().max(100).nullable().optional(),
  testCaseIds: z.array(z.string().uuid()).min(1, "Select at least one test case").max(200),
});
export type CreateTestRunRequest = z.infer<typeof CreateTestRunSchema>;

export const UpdateTestRunSchema = z
  .object({
    name: z.string().trim().min(2).max(255).optional(),
    description: z.string().max(10000).nullable().optional(),
    environment: z.string().trim().max(100).nullable().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined || data.description !== undefined || data.environment !== undefined,
    {
      message: "At least one updatable field must be provided",
    },
  );
export type UpdateTestRunRequest = z.infer<typeof UpdateTestRunSchema>;

export const CompleteTestRunSchema = z.object({
  status: z.enum(["COMPLETED", "ABORTED"]).default("COMPLETED"),
});
export type CompleteTestRunRequest = z.infer<typeof CompleteTestRunSchema>;

export const ExecutedTestResultStatusSchema = z.enum(["PASS", "FAIL", "BLOCKED", "SKIPPED"]);
export type ExecutedTestResultStatus = z.infer<typeof ExecutedTestResultStatusSchema>;

export const RecordTestResultSchema = z.object({
  status: ExecutedTestResultStatusSchema,
  stepResults: z.array(StepResultSchema).max(100).default([]),
  actualNotes: z.string().max(10000).nullable().optional(),
  environment: z.string().trim().max(100).nullable().optional(),
});
export type RecordTestResultRequest = z.infer<typeof RecordTestResultSchema>;

export const TestRunCountsSchema = z.object({
  total: z.number().int().min(0),
  untested: z.number().int().min(0),
  pass: z.number().int().min(0),
  fail: z.number().int().min(0),
  blocked: z.number().int().min(0),
  skipped: z.number().int().min(0),
});
export type TestRunCounts = z.infer<typeof TestRunCountsSchema>;

export const TestRunSummarySchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  status: TestRunStatusSchema,
  environment: z.string().nullable(),
  createdBy: z.object({
    id: z.string().uuid(),
    fullName: z.string(),
  }),
  startedAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  counts: TestRunCountsSchema,
});
export type TestRunSummary = z.infer<typeof TestRunSummarySchema>;

export const TestResultLinkedBugSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  status: z.string(),
  severity: z.string(),
});
export type TestResultLinkedBug = z.infer<typeof TestResultLinkedBugSchema>;

export const TestResultItemSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  testRunId: z.string().uuid(),
  testCaseId: z.string().uuid(),
  testCaseSnapshot: TestCaseSnapshotSchema,
  stepsSnapshot: z.array(TestStepSchema),
  status: TestResultStatusSchema,
  stepResults: z.array(StepResultSchema),
  actualNotes: z.string().nullable(),
  environment: z.string().nullable(),
  executedBy: z
    .object({
      id: z.string().uuid(),
      fullName: z.string(),
    })
    .nullable(),
  executedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  linkedBugs: z.array(TestResultLinkedBugSchema),
});
export type TestResultItem = z.infer<typeof TestResultItemSchema>;

export const TestRunDetailSchema = TestRunSummarySchema.extend({
  results: z.array(TestResultItemSchema),
});
export type TestRunDetail = z.infer<typeof TestRunDetailSchema>;
