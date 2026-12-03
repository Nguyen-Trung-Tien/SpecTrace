import { sql } from "drizzle-orm";
import { check, integer, pgTable, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";
import { counterEntityTypeEnum } from "./enums.js";
import { projects } from "./projects.js";

export const projectCounters = pgTable(
  "project_counters",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    entityType: counterEntityTypeEnum("entity_type").notNull(),
    lastValue: integer("last_value").default(0).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.entityType] }),
    check("chk_project_counters_non_negative", sql`${table.lastValue} >= 0`),
  ],
);
