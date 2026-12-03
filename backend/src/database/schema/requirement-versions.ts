import { sql } from "drizzle-orm";
import {
  check,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { uuidv7 } from "uuidv7";
import { requirementStatusEnum } from "./enums.js";
import { projects } from "./projects.js";
import { requirements } from "./requirements.js";
import { users } from "./users.js";

export const requirementVersions = pgTable(
  "requirement_versions",
  {
    id: uuid("id")
      .$defaultFn(() => uuidv7())
      .primaryKey(),
    requirementId: uuid("requirement_id")
      .notNull()
      .references(() => requirements.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    acceptanceCriteria: text("acceptance_criteria"),
    status: requirementStatusEnum("status").notNull(),
    changeSummary: text("change_summary"),
    changedBy: uuid("changed_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uidx_req_versions_req_number").on(table.requirementId, table.versionNumber),
    check("chk_req_versions_number_positive", sql`${table.versionNumber} >= 1`),
  ],
);
