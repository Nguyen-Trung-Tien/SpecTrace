import { type PaginatedResult, apiClient } from "@/lib/api-client";
import type {
  CreateRequirementRequest,
  RequirementDetail,
  RequirementListQuery,
  RequirementSummary,
  RequirementVersion,
  RequirementVersionCompare,
  UpdateRequirementRequest,
} from "../types";

function buildQueryString(params: Partial<RequirementListQuery>): string {
  const sp = new URLSearchParams();
  if (params.page !== undefined) sp.set("page", String(params.page));
  if (params.limit !== undefined) sp.set("limit", String(params.limit));
  if (params.q) sp.set("q", params.q);
  if (params.status) sp.set("status", params.status);
  if (params.priority) sp.set("priority", params.priority);
  if (params.uncoveredOnly) sp.set("uncoveredOnly", "true");
  if (params.sortBy) sp.set("sortBy", params.sortBy);
  if (params.sortOrder) sp.set("sortOrder", params.sortOrder);
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export const requirementsApi = {
  list: (
    projectId: string,
    query: Partial<RequirementListQuery>,
  ): Promise<PaginatedResult<RequirementSummary[]>> =>
    apiClient.getPaginated<RequirementSummary[]>(
      `/projects/${projectId}/requirements${buildQueryString(query)}`,
    ),

  getById: (projectId: string, reqId: string): Promise<RequirementDetail> =>
    apiClient.get<RequirementDetail>(`/projects/${projectId}/requirements/${reqId}`),

  create: (projectId: string, body: CreateRequirementRequest): Promise<RequirementDetail> =>
    apiClient.post<RequirementDetail>(`/projects/${projectId}/requirements`, body),

  update: (
    projectId: string,
    reqId: string,
    body: UpdateRequirementRequest,
  ): Promise<RequirementDetail> =>
    apiClient.patch<RequirementDetail>(`/projects/${projectId}/requirements/${reqId}`, body),

  remove: (projectId: string, reqId: string): Promise<{ id: string; deleted: true }> =>
    apiClient.delete<{ id: string; deleted: true }>(`/projects/${projectId}/requirements/${reqId}`),

  listVersions: (projectId: string, reqId: string): Promise<RequirementVersion[]> =>
    apiClient.get<RequirementVersion[]>(`/projects/${projectId}/requirements/${reqId}/versions`),

  compareVersions: (
    projectId: string,
    reqId: string,
    from: number,
    to: number,
  ): Promise<RequirementVersionCompare> =>
    apiClient.get<RequirementVersionCompare>(
      `/projects/${projectId}/requirements/${reqId}/versions/compare?from=${from}&to=${to}`,
    ),
};
