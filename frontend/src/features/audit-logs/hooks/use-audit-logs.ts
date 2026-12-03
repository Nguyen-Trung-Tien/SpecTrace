"use client";

import { useQuery } from "@tanstack/react-query";
import { type AuditLogsQueryParams, listAuditLogs } from "../api/audit-logs.api";

export function useAuditLogs(projectId: string, params: AuditLogsQueryParams) {
  return useQuery({
    queryKey: ["audit-logs", projectId, params],
    queryFn: () => listAuditLogs(projectId, params),
    enabled: Boolean(projectId),
  });
}
