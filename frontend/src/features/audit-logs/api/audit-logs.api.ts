import { apiClient } from "@/lib/api-client";
import type { AuditAction, AuditEntityType, AuditLogItem, PaginationMeta } from "@spectrace/shared";

export interface AuditLogsQueryParams {
  page?: number;
  limit?: number;
  entityType?: AuditEntityType;
  action?: AuditAction;
}

export async function listAuditLogs(
  projectId: string,
  params: AuditLogsQueryParams = {},
): Promise<{ items: AuditLogItem[]; pagination: PaginationMeta }> {
  const search = new URLSearchParams();
  if (params.page) search.set("page", String(params.page));
  if (params.limit) search.set("limit", String(params.limit));
  if (params.entityType) search.set("entityType", params.entityType);
  if (params.action) search.set("action", params.action);
  const qs = search.toString();
  return apiClient.getPaginated<AuditLogItem[]>(
    `/projects/${projectId}/audit-logs${qs ? `?${qs}` : ""}`,
  );
}
