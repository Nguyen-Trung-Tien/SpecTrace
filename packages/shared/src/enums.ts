import { z } from "zod";

export const ProjectRoleSchema = z.enum(["ADMIN", "BA", "QA", "DEV", "VIEWER"]);
export type ProjectRole = z.infer<typeof ProjectRoleSchema>;
export const Role = ProjectRoleSchema.enum;

export const CounterEntityTypeSchema = z.enum(["REQ", "TC", "TR", "BUG"]);
export type CounterEntityType = z.infer<typeof CounterEntityTypeSchema>;

export const RequirementStatusSchema = z.enum(["DRAFT", "REVIEW", "APPROVED", "DEPRECATED"]);
export type RequirementStatus = z.infer<typeof RequirementStatusSchema>;

export const PriorityLevelSchema = z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);
export type PriorityLevel = z.infer<typeof PriorityLevelSchema>;

export const TestCaseStatusSchema = z.enum(["DRAFT", "READY", "NEEDS_REVIEW", "DEPRECATED"]);
export type TestCaseStatus = z.infer<typeof TestCaseStatusSchema>;

export const TestRunStatusSchema = z.enum(["PLANNED", "IN_PROGRESS", "COMPLETED", "ABORTED"]);
export type TestRunStatus = z.infer<typeof TestRunStatusSchema>;

export const TestResultStatusSchema = z.enum(["UNTESTED", "PASS", "FAIL", "BLOCKED", "SKIPPED"]);
export type TestResultStatus = z.infer<typeof TestResultStatusSchema>;

export const BugSeveritySchema = z.enum(["BLOCKER", "CRITICAL", "MAJOR", "MINOR", "TRIVIAL"]);
export type BugSeverity = z.infer<typeof BugSeveritySchema>;

export const BugStatusSchema = z.enum([
  "OPEN",
  "IN_PROGRESS",
  "FIXED",
  "VERIFIED",
  "REOPENED",
  "CLOSED",
  "WONT_FIX",
]);
export type BugStatus = z.infer<typeof BugStatusSchema>;

export const AuditEntityTypeSchema = z.enum([
  "USER",
  "PROJECT",
  "PROJECT_MEMBER",
  "REQUIREMENT",
  "TEST_CASE",
  "TEST_RUN",
  "TEST_RESULT",
  "BUG",
]);
export type AuditEntityType = z.infer<typeof AuditEntityTypeSchema>;

export const AuditActionSchema = z.enum([
  "CREATE",
  "UPDATE",
  "DELETE",
  "RESTORE",
  "STATUS_CHANGE",
  "VERSION_BUMP",
  "FLAG_NEEDS_REVIEW",
  "LINK",
  "UNLINK",
  "MEMBER_ADD",
  "MEMBER_ROLE_CHANGE",
  "MEMBER_REMOVE",
  "LOGIN",
  "LOGOUT",
]);
export type AuditAction = z.infer<typeof AuditActionSchema>;

export const NotificationTypeSchema = z.enum([
  "IMPACT_NEEDS_REVIEW",
  "TEST_CASE_REVIEWED",
  "TEST_RUN_COMPLETED",
  "BUG_CREATED",
  "BUG_ASSIGNED",
  "BUG_STATUS_CHANGED",
  "MEMBER_ADDED",
]);
export type NotificationType = z.infer<typeof NotificationTypeSchema>;
