import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { uuidv7 } from "uuidv7";
import { bugSeverityEnum, bugStatusEnum } from "./enums.js";
import { projects } from "./projects.js";
import { requirements } from "./requirements.js";
import { testCases } from "./test-cases.js";
import { testResults } from "./test-results.js";
import { users } from "./users.js";

export const bugs = pgTable(
  "bugs",
  {
    id: uuid("id")
      .$defaultFn(() => uuidv7())
      .primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 32 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").default("").notNull(),
    stepsToReproduce: text("steps_to_reproduce").default("").notNull(),
    expectedResult: text("expected_result"),
    actualResult: text("actual_result"),
    environment: varchar("environment", { length: 100 }),
    severity: bugSeverityEnum("severity").default("MAJOR").notNull(),
    status: bugStatusEnum("status").default("OPEN").notNull(),
    version: integer("version").default(1).notNull(),
    testResultId: uuid("test_result_id").references(() => testResults.id, {
      onDelete: "set null",
    }),
    testCaseId: uuid("test_case_id").references(() => testCases.id, {
      onDelete: "set null",
    }),
    requirementId: uuid("requirement_id").references(() => requirements.id, {
      onDelete: "set null",
    }),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uidx_bugs_project_code_active")
      .on(table.projectId, table.code)
      .where(sql`${table.deletedAt} IS NULL`),
    index("idx_bugs_code_btree").using("btree", table.code).where(sql`${table.deletedAt} IS NULL`),
    index("idx_bugs_title_trgm").using("gin", table.title.op("gin_trgm_ops")),
    index("idx_bugs_project_status_sev")
      .on(table.projectId, table.status, table.severity, sql`${table.updatedAt} DESC`)
      .where(sql`${table.deletedAt} IS NULL`),
    index("idx_bugs_test_result").on(table.testResultId).where(sql`${table.deletedAt} IS NULL`),
    check("chk_bugs_version_positive", sql`${table.version} >= 1`),
  ],
);
