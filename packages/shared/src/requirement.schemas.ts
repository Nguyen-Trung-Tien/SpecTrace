import { z } from "zod";
import { PriorityLevelSchema, RequirementStatusSchema, TestCaseStatusSchema } from "./enums.js";

export const RequirementSortBySchema = z.enum([
  "createdAt",
  "updatedAt",
  "code",
  "priority",
  "status",
  "version",
]);
export type RequirementSortBy = z.infer<typeof RequirementSortBySchema>;

export const SortOrderSchema = z.enum(["asc", "desc"]);
export type SortOrder = z.infer<typeof SortOrderSchema>;

export const RequirementListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().optional(),
  priority: z.string().trim().optional(),
  uncoveredOnly: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((v) => v === true || v === "true")
    .optional(),
  sortBy: RequirementSortBySchema.default("updatedAt"),
  sortOrder: SortOrderSchema.default("desc"),
});
export type RequirementListQuery = z.infer<typeof RequirementListQuerySchema>;

export const CreateRequirementSchema = z.object({
  title: z.string().trim().min(2).max(255),
  description: z.string().max(50000).default(""),
  acceptanceCriteria: z.string().max(50000).nullable().optional(),
  priority: PriorityLevelSchema.default("MEDIUM"),
  status: z.enum(["DRAFT", "REVIEW"]).default("DRAFT"),
});
export type CreateRequirementRequest = z.infer<typeof CreateRequirementSchema>;

export const UpdateRequirementSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    title: z.string().trim().min(2).max(255).optional(),
    description: z.string().max(50000).optional(),
    acceptanceCriteria: z.string().max(50000).nullable().optional(),
    priority: PriorityLevelSchema.optional(),
    status: RequirementStatusSchema.optional(),
    changeSummary: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.acceptanceCriteria !== undefined ||
      data.priority !== undefined ||
      data.status !== undefined,
    {
      message: "At least one updatable field must be provided",
    },
  );
export type UpdateRequirementRequest = z.infer<typeof UpdateRequirementSchema>;

export const CompareRequirementVersionsQuerySchema = z.object({
  from: z.coerce.number().int().min(1),
  to: z.coerce.number().int().min(1),
});
export type CompareRequirementVersionsQuery = z.infer<typeof CompareRequirementVersionsQuerySchema>;

export const LinkedTestCaseSummarySchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  status: TestCaseStatusSchema,
  priority: PriorityLevelSchema,
  linkedReqVersion: z.number().int().min(1),
});
export type LinkedTestCaseSummary = z.infer<typeof LinkedTestCaseSummarySchema>;

export const RequirementSummarySchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  status: RequirementStatusSchema,
  priority: PriorityLevelSchema,
  version: z.number().int().min(1),
  linkedTestCaseCount: z.number().int().min(0),
  needsReviewCount: z.number().int().min(0),
  createdBy: z.string().uuid(),
  updatedBy: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type RequirementSummary = z.infer<typeof RequirementSummarySchema>;

export const RequirementDetailSchema = RequirementSummarySchema.extend({
  description: z.string(),
  acceptanceCriteria: z.string().nullable(),
  linkedTestCases: z.array(LinkedTestCaseSummarySchema),
});
export type RequirementDetail = z.infer<typeof RequirementDetailSchema>;

export const RequirementVersionSchema = z.object({
  id: z.string().uuid(),
  requirementId: z.string().uuid(),
  projectId: z.string().uuid(),
  versionNumber: z.number().int().min(1),
  title: z.string(),
  description: z.string(),
  acceptanceCriteria: z.string().nullable(),
  status: RequirementStatusSchema,
  changeSummary: z.string().nullable(),
  changedBy: z.string().uuid(),
  createdAt: z.string().datetime(),
});
export type RequirementVersion = z.infer<typeof RequirementVersionSchema>;

export const RequirementVersionCompareSchema = z.object({
  requirementId: z.string().uuid(),
  code: z.string(),
  from: RequirementVersionSchema,
  to: RequirementVersionSchema,
  changedFields: z.object({
    title: z.boolean(),
    description: z.boolean(),
    acceptanceCriteria: z.boolean(),
    status: z.boolean(),
  }),
});
export type RequirementVersionCompare = z.infer<typeof RequirementVersionCompareSchema>;
