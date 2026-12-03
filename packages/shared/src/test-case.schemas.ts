import { z } from "zod";
import { PriorityLevelSchema, RequirementStatusSchema, TestCaseStatusSchema } from "./enums.js";
import { SortOrderSchema } from "./requirement.schemas.js";

export const TestStepSchema = z.object({
  id: z.string().uuid(),
  order: z.number().int().min(1),
  action: z.string().trim().min(1).max(2000),
  expectedResult: z.string().trim().min(1).max(2000),
});
export type TestStep = z.infer<typeof TestStepSchema>;

export const TestCaseSortBySchema = z.enum([
  "createdAt",
  "updatedAt",
  "code",
  "priority",
  "status",
]);
export type TestCaseSortBy = z.infer<typeof TestCaseSortBySchema>;

export const TestCaseListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().optional(),
  priority: z.string().trim().optional(),
  sortBy: TestCaseSortBySchema.default("updatedAt"),
  sortOrder: SortOrderSchema.default("desc"),
});
export type TestCaseListQuery = z.infer<typeof TestCaseListQuerySchema>;

export const CreateTestCaseSchema = z.object({
  title: z.string().trim().min(2).max(255),
  preconditions: z.string().max(10000).nullable().optional(),
  priority: PriorityLevelSchema.default("MEDIUM"),
  status: z.enum(["DRAFT", "READY"]).default("DRAFT"),
  steps: z.array(TestStepSchema).min(1, "At least one test step is required").max(100),
  requirementIds: z.array(z.string().uuid()).max(50).optional(),
});
export type CreateTestCaseRequest = z.infer<typeof CreateTestCaseSchema>;

export const UpdateTestCaseSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    title: z.string().trim().min(2).max(255).optional(),
    preconditions: z.string().max(10000).nullable().optional(),
    priority: PriorityLevelSchema.optional(),
    status: z.enum(["DRAFT", "READY", "DEPRECATED"]).optional(),
    steps: z.array(TestStepSchema).min(1, "At least one test step is required").max(100).optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.preconditions !== undefined ||
      data.priority !== undefined ||
      data.status !== undefined ||
      data.steps !== undefined,
    {
      message: "At least one updatable field must be provided",
    },
  );
export type UpdateTestCaseRequest = z.infer<typeof UpdateTestCaseSchema>;

export const LinkRequirementSchema = z.object({
  requirementId: z.string().uuid(),
});
export type LinkRequirementRequest = z.infer<typeof LinkRequirementSchema>;

export const LinkedRequirementSummarySchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  status: RequirementStatusSchema,
  linkedReqVersion: z.number().int().min(1),
  currentReqVersion: z.number().int().min(1),
  hasVersionDrift: z.boolean(),
});
export type LinkedRequirementSummary = z.infer<typeof LinkedRequirementSummarySchema>;

export const TestCaseSummarySchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  status: TestCaseStatusSchema,
  priority: PriorityLevelSchema,
  version: z.number().int().min(1),
  stepCount: z.number().int().min(0),
  linkedRequirementCount: z.number().int().min(0),
  createdBy: z.string().uuid(),
  updatedBy: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type TestCaseSummary = z.infer<typeof TestCaseSummarySchema>;

export const TestCaseDetailSchema = TestCaseSummarySchema.extend({
  preconditions: z.string().nullable(),
  steps: z.array(TestStepSchema),
  linkedRequirements: z.array(LinkedRequirementSummarySchema),
});
export type TestCaseDetail = z.infer<typeof TestCaseDetailSchema>;

export const ReqTestCaseLinkSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  requirementId: z.string().uuid(),
  testCaseId: z.string().uuid(),
  linkedReqVersion: z.number().int().min(1),
  linkedBy: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ReqTestCaseLink = z.infer<typeof ReqTestCaseLinkSchema>;
