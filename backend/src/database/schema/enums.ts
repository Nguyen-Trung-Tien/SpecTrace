import { pgEnum } from "drizzle-orm/pg-core";

export const projectRoleEnum = pgEnum("project_role", ["ADMIN", "BA", "QA", "DEV", "VIEWER"]);

export const counterEntityTypeEnum = pgEnum("counter_entity_type", ["REQ", "TC", "TR", "BUG"]);

export const requirementStatusEnum = pgEnum("requirement_status", [
  "DRAFT",
  "REVIEW",
  "APPROVED",
  "DEPRECATED",
]);

export const priorityLevelEnum = pgEnum("priority_level", ["CRITICAL", "HIGH", "MEDIUM", "LOW"]);

export const testCaseStatusEnum = pgEnum("test_case_status", [
  "DRAFT",
  "READY",
  "NEEDS_REVIEW",
  "DEPRECATED",
]);

export const testRunStatusEnum = pgEnum("test_run_status", [
  "PLANNED",
  "IN_PROGRESS",
  "COMPLETED",
  "ABORTED",
]);

export const testResultStatusEnum = pgEnum("test_result_status", [
  "UNTESTED",
  "PASS",
  "FAIL",
  "BLOCKED",
  "SKIPPED",
]);

export const bugSeverityEnum = pgEnum("bug_severity", [
  "BLOCKER",
  "CRITICAL",
  "MAJOR",
  "MINOR",
  "TRIVIAL",
]);

export const bugStatusEnum = pgEnum("bug_status", [
  "OPEN",
  "IN_PROGRESS",
  "FIXED",
  "VERIFIED",
  "REOPENED",
  "CLOSED",
  "WONT_FIX",
]);

export const auditEntityTypeEnum = pgEnum("audit_entity_type", [
  "USER",
  "PROJECT",
  "PROJECT_MEMBER",
  "REQUIREMENT",
  "TEST_CASE",
  "TEST_RUN",
  "TEST_RESULT",
  "BUG",
]);

export const auditActionEnum = pgEnum("audit_action", [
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

export const notificationTypeEnum = pgEnum("notification_type", [
  "IMPACT_NEEDS_REVIEW",
  "TEST_CASE_REVIEWED",
  "TEST_RUN_COMPLETED",
  "BUG_CREATED",
  "BUG_ASSIGNED",
  "BUG_STATUS_CHANGED",
  "MEMBER_ADDED",
]);
