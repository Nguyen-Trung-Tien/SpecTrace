import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { uuidv7 } from "uuidv7";
import { projects } from "./projects.js";
import { requirements } from "./requirements.js";
import { testCases } from "./test-cases.js";
import { users } from "./users.js";

export const reqTestcaseLinks = pgTable(
  "req_testcase_links",
  {
    id: uuid("id")
      .$defaultFn(() => uuidv7())
      .primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    requirementId: uuid("requirement_id")
      .notNull()
      .references(() => requirements.id, { onDelete: "cascade" }),
    testCaseId: uuid("test_case_id")
      .notNull()
      .references(() => testCases.id, { onDelete: "cascade" }),
    linkedReqVersion: integer("linked_req_version").default(1).notNull(),
    linkedBy: uuid("linked_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uidx_links_req_tc").on(table.requirementId, table.testCaseId),
    index("idx_links_project_tc").on(table.projectId, table.testCaseId),
    index("idx_links_project_req").on(table.projectId, table.requirementId),
    check("chk_links_req_version_positive", sql`${table.linkedReqVersion} >= 1`),
  ],
);
