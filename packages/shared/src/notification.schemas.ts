import { z } from "zod";
import { NotificationTypeSchema } from "./enums.js";

export const ListNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  unreadOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  projectId: z.string().uuid().optional(),
});
export type ListNotificationsQuery = z.infer<typeof ListNotificationsQuerySchema>;

export const NotificationItemSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  projectId: z.string().uuid(),
  type: NotificationTypeSchema,
  title: z.string(),
  metadata: z.record(z.unknown()).nullable().optional(),
  link: z.string().nullable(),
  isRead: z.boolean(),
  createdAt: z.string().datetime(),
});
export type NotificationItem = z.infer<typeof NotificationItemSchema>;

export const NotificationsListDataSchema = z.object({
  items: z.array(NotificationItemSchema),
  unreadCount: z.number().int().min(0),
});
export type NotificationsListData = z.infer<typeof NotificationsListDataSchema>;

export const SseEventTypeSchema = z.enum([
  "requirement.updated_impact",
  "testcase.reviewed",
  "testrun.updated",
  "bug.created",
  "bug.status_changed",
  "member.updated",
]);
export type SseEventType = z.infer<typeof SseEventTypeSchema>;

export const SseEventPayloadSchema = z.object({
  type: SseEventTypeSchema,
  projectId: z.string().uuid(),
  actorId: z.string().uuid().nullable(),
  entityCode: z.string().nullable(),
  message: z.string(),
  metadata: z.record(z.unknown()).nullable().optional(),
  link: z.string().nullable(),
  recipientUserIds: z.array(z.string().uuid()),
  timestamp: z.string().datetime(),
});
export type SseEventPayload = z.infer<typeof SseEventPayloadSchema>;
