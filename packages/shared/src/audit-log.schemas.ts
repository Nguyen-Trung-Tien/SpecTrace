import { z } from "zod";
import { AuditActionSchema, AuditEntityTypeSchema } from "./enums.js";

export const ListAuditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  entityType: AuditEntityTypeSchema.optional(),
  action: AuditActionSchema.optional(),
  actorId: z.string().uuid().optional(),
  entityId: z.string().uuid().optional(),
});
export type ListAuditLogsQuery = z.infer<typeof ListAuditLogsQuerySchema>;

export const AuditLogItemSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid().nullable(),
  actorId: z.string().uuid().nullable(),
  actorName: z.string().nullable(),
  actorEmail: z.string().nullable(),
  entityType: AuditEntityTypeSchema,
  entityId: z.string().uuid(),
  entityCode: z.string().nullable(),
  action: AuditActionSchema,
  diffJson: z.record(z.unknown()),
  createdAt: z.string().datetime(),
});
export type AuditLogItem = z.infer<typeof AuditLogItemSchema>;
