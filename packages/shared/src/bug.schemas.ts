import { z } from "zod";
import { BugSeveritySchema, type BugStatus, BugStatusSchema, type ProjectRole } from "./enums.js";
import { SortOrderSchema } from "./requirement.schemas.js";

export const ALLOWED_BUG_TRANSITIONS: Record<BugStatus, readonly BugStatus[]> = {
  OPEN: ["IN_PROGRESS", "WONT_FIX"],
  IN_PROGRESS: ["FIXED", "OPEN", "WONT_FIX"],
  FIXED: ["VERIFIED", "REOPENED"],
  VERIFIED: ["CLOSED", "REOPENED"],
  REOPENED: ["IN_PROGRESS", "WONT_FIX"],
  WONT_FIX: ["CLOSED", "REOPENED"],
  CLOSED: ["REOPENED"],
};

export const BUG_TRANSITION_ROLES: Record<
  BugStatus,
  Partial<Record<BugStatus, readonly ProjectRole[]>>
> = {
  OPEN: {
    IN_PROGRESS: ["DEV", "ADMIN"],
    WONT_FIX: ["DEV", "QA", "ADMIN"],
  },
  IN_PROGRESS: {
    FIXED: ["DEV", "ADMIN"],
    OPEN: ["DEV", "ADMIN"],
    WONT_FIX: ["DEV", "ADMIN"],
  },
  FIXED: {
    VERIFIED: ["QA", "ADMIN"],
    REOPENED: ["QA", "ADMIN"],
  },
  VERIFIED: {
    CLOSED: ["QA", "ADMIN"],
    REOPENED: ["QA", "ADMIN"],
  },
  REOPENED: {
    IN_PROGRESS: ["DEV", "ADMIN"],
    WONT_FIX: ["DEV", "QA", "ADMIN"],
  },
  WONT_FIX: {
    CLOSED: ["QA", "ADMIN"],
    REOPENED: ["QA", "BA", "ADMIN"],
  },
  CLOSED: {
    REOPENED: ["QA", "BA", "ADMIN"],
  },
};

export function canTransitionBug(
  fromStatus: BugStatus,
  toStatus: BugStatus,
  role: ProjectRole,
): { validState: boolean; validRole: boolean } {
  const allowedTargets = ALLOWED_BUG_TRANSITIONS[fromStatus] ?? [];
  if (!allowedTargets.includes(toStatus)) {
    return { validState: false, validRole: false };
  }
  const allowedRoles = BUG_TRANSITION_ROLES[fromStatus]?.[toStatus] ?? [];
  return {
    validState: true,
    validRole: allowedRoles.includes(role),
  };
}

export function getAllowedBugTransitionsForRole(
  fromStatus: BugStatus,
  role: ProjectRole,
): BugStatus[] {
  const targets = ALLOWED_BUG_TRANSITIONS[fromStatus] ?? [];
  return targets.filter((toStatus) => canTransitionBug(fromStatus, toStatus, role).validRole);
}

export const BugSortBySchema = z.enum(["createdAt", "updatedAt", "code", "severity", "status"]);
export type BugSortBy = z.infer<typeof BugSortBySchema>;

export const BugListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().optional(),
  severity: z.string().trim().optional(),
  assigneeId: z.string().uuid().optional(),
  sortBy: BugSortBySchema.default("updatedAt"),
  sortOrder: SortOrderSchema.default("desc"),
});
export type BugListQuery = z.infer<typeof BugListQuerySchema>;

export const CreateBugSchema = z.object({
  title: z.string().trim().min(2).max(255),
  description: z.string().max(50000).default(""),
  stepsToReproduce: z.string().max(50000).default(""),
  expectedResult: z.string().max(10000).nullable().optional(),
  actualResult: z.string().max(10000).nullable().optional(),
  environment: z.string().trim().max(100).nullable().optional(),
  severity: BugSeveritySchema.default("MAJOR"),
  assigneeId: z.string().uuid().nullable().optional(),
  requirementId: z.string().uuid().nullable().optional(),
  testCaseId: z.string().uuid().nullable().optional(),
});
export type CreateBugRequest = z.infer<typeof CreateBugSchema>;

export const CreateBugFromResultSchema = z.object({
  title: z.string().trim().min(2).max(255).optional(),
  description: z.string().max(50000).optional(),
  stepsToReproduce: z.string().max(50000).optional(),
  expectedResult: z.string().max(10000).nullable().optional(),
  actualResult: z.string().max(10000).nullable().optional(),
  environment: z.string().trim().max(100).nullable().optional(),
  severity: BugSeveritySchema.default("MAJOR"),
  assigneeId: z.string().uuid().nullable().optional(),
  requirementId: z.string().uuid().nullable().optional(),
});
export type CreateBugFromResultRequest = z.infer<typeof CreateBugFromResultSchema>;

export const UpdateBugSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    title: z.string().trim().min(2).max(255).optional(),
    description: z.string().max(50000).optional(),
    stepsToReproduce: z.string().max(50000).optional(),
    expectedResult: z.string().max(10000).nullable().optional(),
    actualResult: z.string().max(10000).nullable().optional(),
    environment: z.string().trim().max(100).nullable().optional(),
    severity: BugSeveritySchema.optional(),
    assigneeId: z.string().uuid().nullable().optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.stepsToReproduce !== undefined ||
      data.expectedResult !== undefined ||
      data.actualResult !== undefined ||
      data.environment !== undefined ||
      data.severity !== undefined ||
      data.assigneeId !== undefined,
    {
      message: "At least one updatable field must be provided",
    },
  );
export type UpdateBugRequest = z.infer<typeof UpdateBugSchema>;

export const TransitionBugSchema = z.object({
  expectedVersion: z.number().int().min(1),
  toStatus: BugStatusSchema,
  comment: z.string().trim().max(2000).optional(),
});
export type TransitionBugRequest = z.infer<typeof TransitionBugSchema>;

export const BugUserRefSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  email: z.string().optional(),
});
export type BugUserRef = z.infer<typeof BugUserRefSchema>;

export const BugSummarySchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  severity: BugSeveritySchema,
  status: BugStatusSchema,
  version: z.number().int().min(1),
  environment: z.string().nullable(),
  testResultId: z.string().uuid().nullable(),
  testCaseId: z.string().uuid().nullable(),
  testCaseCode: z.string().nullable(),
  testRunId: z.string().uuid().nullable(),
  testRunCode: z.string().nullable(),
  requirementId: z.string().uuid().nullable(),
  requirementCode: z.string().nullable(),
  reporter: BugUserRefSchema,
  assignee: BugUserRefSchema.nullable(),
  resolvedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type BugSummary = z.infer<typeof BugSummarySchema>;

export const BugDetailSchema = BugSummarySchema.extend({
  description: z.string(),
  stepsToReproduce: z.string(),
  expectedResult: z.string().nullable(),
  actualResult: z.string().nullable(),
  testCaseTitle: z.string().nullable(),
  requirementTitle: z.string().nullable(),
});
export type BugDetail = z.infer<typeof BugDetailSchema>;
