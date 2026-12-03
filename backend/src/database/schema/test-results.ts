import { sql } from "drizzle-orm";
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { uuidv7 } from "uuidv7";
import { testResultStatusEnum } from "./enums.js";
import { projects } from "./projects.js";
import { type TestStepJson, testCases } from "./test-cases.js";
import { testRuns } from "./test-runs.js";
import { users } from "./users.js";

export interface TestCaseSnapshotJson {
  code: string;
  title: string;
  preconditions: string | null;
  steps: TestStepJson[];
}

export interface StepResultJson {
  stepId: string;
  status: "UNTESTED" | "PASS" | "FAIL" | "BLOCKED" | "SKIPPED";
  actualResult: string | null;
}

export const testResults = pgTable(
  "test_results",
  {
    id: uuid("id")
      .$defaultFn(() => uuidv7())
      .primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    testRunId: uuid("test_run_id")
      .notNull()
      .references(() => testRuns.id, { onDelete: "cascade" }),
    testCaseId: uuid("test_case_id")
      .notNull()
      .references(() => testCases.id, { onDelete: "restrict" }),
    testCaseSnapshot: jsonb("test_case_snapshot").$type<TestCaseSnapshotJson>().notNull(),
    stepsSnapshot: jsonb("steps_snapshot").$type<TestStepJson[]>().default([]).notNull(),
    status: testResultStatusEnum("status").default("UNTESTED").notNull(),
    stepResults: jsonb("step_results").$type<StepResultJson[]>().default([]).notNull(),
    actualNotes: text("actual_notes"),
    environment: varchar("environment", { length: 100 }),
    executedBy: uuid("executed_by").references(() => users.id, { onDelete: "set null" }),
    executedAt: timestamp("executed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uidx_results_run_tc").on(table.testRunId, table.testCaseId),
    index("idx_results_run_status").on(table.testRunId, table.status),
    index("idx_results_tc_executed").on(
      table.projectId,
      table.testCaseId,
      sql`${table.executedAt} DESC`,
    ),
  ],
);
