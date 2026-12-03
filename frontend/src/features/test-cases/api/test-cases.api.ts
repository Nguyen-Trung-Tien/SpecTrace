import { type PaginatedResult, apiClient } from "@/lib/api-client";
import type {
  CreateTestCaseRequest,
  LinkRequirementRequest,
  ReqTestCaseLink,
  TestCaseDetail,
  TestCaseListQuery,
  TestCaseSummary,
  UpdateTestCaseRequest,
} from "../types";

function buildQueryString(params: Partial<TestCaseListQuery>): string {
  const sp = new URLSearchParams();
  if (params.page !== undefined) sp.set("page", String(params.page));
  if (params.limit !== undefined) sp.set("limit", String(params.limit));
  if (params.q) sp.set("q", params.q);
  if (params.status) sp.set("status", params.status);
  if (params.priority) sp.set("priority", params.priority);
  if (params.sortBy) sp.set("sortBy", params.sortBy);
  if (params.sortOrder) sp.set("sortOrder", params.sortOrder);
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export const testCasesApi = {
  list: (
    projectId: string,
    query: Partial<TestCaseListQuery>,
  ): Promise<PaginatedResult<TestCaseSummary[]>> =>
    apiClient.getPaginated<TestCaseSummary[]>(
      `/projects/${projectId}/test-cases${buildQueryString(query)}`,
    ),

  getById: (projectId: string, tcId: string): Promise<TestCaseDetail> =>
    apiClient.get<TestCaseDetail>(`/projects/${projectId}/test-cases/${tcId}`),

  create: (projectId: string, body: CreateTestCaseRequest): Promise<TestCaseDetail> =>
    apiClient.post<TestCaseDetail>(`/projects/${projectId}/test-cases`, body),

  update: (projectId: string, tcId: string, body: UpdateTestCaseRequest): Promise<TestCaseDetail> =>
    apiClient.patch<TestCaseDetail>(`/projects/${projectId}/test-cases/${tcId}`, body),

  remove: (projectId: string, tcId: string): Promise<{ id: string; deleted: true }> =>
    apiClient.delete<{ id: string; deleted: true }>(`/projects/${projectId}/test-cases/${tcId}`),

  linkRequirement: (
    projectId: string,
    tcId: string,
    body: LinkRequirementRequest,
  ): Promise<ReqTestCaseLink> =>
    apiClient.post<ReqTestCaseLink>(`/projects/${projectId}/test-cases/${tcId}/links`, body),

  unlinkRequirement: (
    projectId: string,
    tcId: string,
    reqId: string,
  ): Promise<{ unlinked: true }> =>
    apiClient.delete<{ unlinked: true }>(
      `/projects/${projectId}/test-cases/${tcId}/links/${reqId}`,
    ),

  acknowledgeReview: (projectId: string, tcId: string): Promise<TestCaseDetail> =>
    apiClient.post<TestCaseDetail>(`/projects/${projectId}/test-cases/${tcId}/acknowledge-review`),
};
