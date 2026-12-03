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
import { priorityLevelEnum, requirementStatusEnum } from "./enums.js";
import { projects } from "./projects.js";
import { users } from "./users.js";

export const requirements = pgTable(
  "requirements",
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
    acceptanceCriteria: text("acceptance_criteria"),
    status: requirementStatusEnum("status").default("DRAFT").notNull(),
    priority: priorityLevelEnum("priority").default("MEDIUM").notNull(),
    version: integer("version").default(1).notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uidx_req_project_code_active")
      .on(table.projectId, table.code)
      .where(sql`${table.deletedAt} IS NULL`),
    index("idx_req_code_btree").using("btree", table.code).where(sql`${table.deletedAt} IS NULL`),
    index("idx_req_title_trgm").using("gin", table.title.op("gin_trgm_ops")),
    index("idx_req_project_status_updated")
      .on(table.projectId, table.status, sql`${table.updatedAt} DESC`)
      .where(sql`${table.deletedAt} IS NULL`),
    check("chk_requirements_version_positive", sql`${table.version} >= 1`),
  ],
);
