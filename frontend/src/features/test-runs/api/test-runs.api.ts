import { type PaginatedResult, apiClient } from "@/lib/api-client";
import type {
  CompleteTestRunRequest,
  CreateTestRunRequest,
  RecordTestResultRequest,
  TestResultItem,
  TestRunDetail,
  TestRunListQuery,
  TestRunSummary,
  UpdateTestRunRequest,
} from "../types";

function buildQueryString(params: Partial<TestRunListQuery>): string {
  const sp = new URLSearchParams();
  if (params.page !== undefined) sp.set("page", String(params.page));
  if (params.limit !== undefined) sp.set("limit", String(params.limit));
  if (params.q) sp.set("q", params.q);
  if (params.status) sp.set("status", params.status);
  if (params.sortBy) sp.set("sortBy", params.sortBy);
  if (params.sortOrder) sp.set("sortOrder", params.sortOrder);
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export const testRunsApi = {
  list: (
    projectId: string,
    query: Partial<TestRunListQuery>,
  ): Promise<PaginatedResult<TestRunSummary[]>> =>
    apiClient.getPaginated<TestRunSummary[]>(
      `/projects/${projectId}/test-runs${buildQueryString(query)}`,
    ),

  getById: (projectId: string, runId: string): Promise<TestRunDetail> =>
    apiClient.get<TestRunDetail>(`/projects/${projectId}/test-runs/${runId}`),

  create: (projectId: string, body: CreateTestRunRequest): Promise<TestRunDetail> =>
    apiClient.post<TestRunDetail>(`/projects/${projectId}/test-runs`, body),

  update: (projectId: string, runId: string, body: UpdateTestRunRequest): Promise<TestRunDetail> =>
    apiClient.patch<TestRunDetail>(`/projects/${projectId}/test-runs/${runId}`, body),

  complete: (
    projectId: string,
    runId: string,
    body: CompleteTestRunRequest,
  ): Promise<TestRunDetail> =>
    apiClient.post<TestRunDetail>(`/projects/${projectId}/test-runs/${runId}/complete`, body),

  remove: (projectId: string, runId: string): Promise<{ id: string; deleted: true }> =>
    apiClient.delete<{ id: string; deleted: true }>(`/projects/${projectId}/test-runs/${runId}`),

  recordResult: (
    projectId: string,
    resultId: string,
    body: RecordTestResultRequest,
  ): Promise<TestResultItem> =>
    apiClient.patch<TestResultItem>(`/projects/${projectId}/test-results/${resultId}`, body),
};
