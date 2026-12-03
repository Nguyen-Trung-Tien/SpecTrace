import { apiClient } from "@/lib/api-client";
import { validateFrontendEnv } from "@/lib/env";
import { useAuthStore } from "@/stores/auth.store";
import type {
  DashboardMetrics,
  PaginationMeta,
  TraceabilityFilter,
  TraceabilityRow,
} from "@spectrace/shared";

export interface TraceabilityQueryParams {
  filter?: TraceabilityFilter;
  q?: string;
  page?: number;
  limit?: number;
}

export async function getTraceabilityMatrix(
  projectId: string,
  params: TraceabilityQueryParams = {},
): Promise<{ items: TraceabilityRow[]; pagination: PaginationMeta }> {
  const search = new URLSearchParams();
  if (params.filter && params.filter !== "all") search.set("filter", params.filter);
  if (params.q) search.set("q", params.q);
  if (params.page) search.set("page", String(params.page));
  if (params.limit) search.set("limit", String(params.limit));
  const qs = search.toString();
  return apiClient.getPaginated<TraceabilityRow[]>(
    `/projects/${projectId}/traceability${qs ? `?${qs}` : ""}`,
  );
}

export async function getDashboardMetrics(projectId: string): Promise<DashboardMetrics> {
  return apiClient.get<DashboardMetrics>(`/projects/${projectId}/dashboard/metrics`);
}

export async function exportTraceabilityCsv(
  projectId: string,
  params: { filter?: TraceabilityFilter; q?: string } = {},
): Promise<void> {
  const baseUrl = validateFrontendEnv().NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
  const search = new URLSearchParams();
  if (params.filter && params.filter !== "all") search.set("filter", params.filter);
  if (params.q) search.set("q", params.q);
  const qs = search.toString();
  const token = useAuthStore.getState().accessToken;

  const response = await fetch(
    `${baseUrl}/projects/${projectId}/traceability/export${qs ? `?${qs}` : ""}`,
    {
      method: "GET",
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    },
  );

  if (!response.ok) {
    throw new Error(`CSV export failed (${response.status})`);
  }

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `spectrace-rtm-${projectId.slice(0, 8)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
}
