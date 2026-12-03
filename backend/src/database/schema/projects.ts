import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { uuidv7 } from "uuidv7";
import { users } from "./users.js";

export const projects = pgTable(
  "projects",
  {
    id: uuid("id")
      .$defaultFn(() => uuidv7())
      .primaryKey(),
    key: varchar("key", { length: 10 }).notNull(),
    name: varchar("name", { length: 150 }).notNull(),
    description: text("description"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uidx_projects_key_active").on(table.key).where(sql`${table.deletedAt} IS NULL`),
    check("chk_projects_key_format", sql`${table.key} ~ '^[A-Z][A-Z0-9]{1,9}$'`),
  ],
);
