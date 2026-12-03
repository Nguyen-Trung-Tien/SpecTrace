import { apiClient } from "@/lib/api-client";
import type { NotificationItem, NotificationsListData, PaginationMeta } from "@spectrace/shared";

export interface NotificationsQueryParams {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
  projectId?: string;
}

export async function listNotifications(
  params: NotificationsQueryParams = {},
): Promise<{ items: NotificationsListData; pagination: PaginationMeta }> {
  const search = new URLSearchParams();
  if (params.page) search.set("page", String(params.page));
  if (params.limit) search.set("limit", String(params.limit));
  if (params.unreadOnly) search.set("unreadOnly", "true");
  if (params.projectId) search.set("projectId", params.projectId);
  const qs = search.toString();
  return apiClient.getPaginated<NotificationsListData>(`/notifications${qs ? `?${qs}` : ""}`);
}

export async function markNotificationRead(id: string): Promise<NotificationItem> {
  return apiClient.patch<NotificationItem>(`/notifications/${id}/read`);
}

export async function markAllNotificationsRead(): Promise<{ updatedCount: number }> {
  return apiClient.patch<{ updatedCount: number }>("/notifications/read-all");
}
