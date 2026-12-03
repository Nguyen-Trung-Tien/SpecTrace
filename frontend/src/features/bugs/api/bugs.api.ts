import { type PaginatedResult, apiClient } from "@/lib/api-client";
import type {
  BugDetail,
  BugListQuery,
  BugSummary,
  CreateBugFromResultRequest,
  CreateBugRequest,
  TransitionBugRequest,
  UpdateBugRequest,
} from "../types";

function buildQueryString(params: Partial<BugListQuery>): string {
  const sp = new URLSearchParams();
  if (params.page !== undefined) sp.set("page", String(params.page));
  if (params.limit !== undefined) sp.set("limit", String(params.limit));
  if (params.q) sp.set("q", params.q);
  if (params.status) sp.set("status", params.status);
  if (params.severity) sp.set("severity", params.severity);
  if (params.assigneeId) sp.set("assigneeId", params.assigneeId);
  if (params.sortBy) sp.set("sortBy", params.sortBy);
  if (params.sortOrder) sp.set("sortOrder", params.sortOrder);
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export const bugsApi = {
  list: (projectId: string, query: Partial<BugListQuery>): Promise<PaginatedResult<BugSummary[]>> =>
    apiClient.getPaginated<BugSummary[]>(`/projects/${projectId}/bugs${buildQueryString(query)}`),

  getById: (projectId: string, bugId: string): Promise<BugDetail> =>
    apiClient.get<BugDetail>(`/projects/${projectId}/bugs/${bugId}`),

  create: (projectId: string, body: CreateBugRequest): Promise<BugDetail> =>
    apiClient.post<BugDetail>(`/projects/${projectId}/bugs`, body),

  createFromResult: (
    projectId: string,
    resultId: string,
    body: CreateBugFromResultRequest,
  ): Promise<BugDetail> =>
    apiClient.post<BugDetail>(`/projects/${projectId}/test-results/${resultId}/create-bug`, body),

  update: (projectId: string, bugId: string, body: UpdateBugRequest): Promise<BugDetail> =>
    apiClient.patch<BugDetail>(`/projects/${projectId}/bugs/${bugId}`, body),

  transition: (projectId: string, bugId: string, body: TransitionBugRequest): Promise<BugDetail> =>
    apiClient.patch<BugDetail>(`/projects/${projectId}/bugs/${bugId}/transition`, body),

  remove: (projectId: string, bugId: string): Promise<{ id: string; deleted: true }> =>
    apiClient.delete<{ id: string; deleted: true }>(`/projects/${projectId}/bugs/${bugId}`),
};
