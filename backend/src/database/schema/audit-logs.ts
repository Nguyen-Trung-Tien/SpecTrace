import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { uuidv7 } from "uuidv7";
import { auditActionEnum, auditEntityTypeEnum } from "./enums.js";
import { projects } from "./projects.js";
import { users } from "./users.js";

export type AuditDiffJson = Record<string, unknown>;

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id")
      .$defaultFn(() => uuidv7())
      .primaryKey(),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    entityType: auditEntityTypeEnum("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    entityCode: varchar("entity_code", { length: 32 }),
    action: auditActionEnum("action").notNull(),
    diffJson: jsonb("diff_json").$type<AuditDiffJson>().default({}).notNull(),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_audit_project_created").on(table.projectId, sql`${table.createdAt} DESC`),
    index("idx_audit_entity").on(
      table.projectId,
      table.entityType,
      table.entityId,
      sql`${table.createdAt} DESC`,
    ),
  ],
);
