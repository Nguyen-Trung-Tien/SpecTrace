"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { testRunsApi } from "../api/test-runs.api";
import type {
  CompleteTestRunRequest,
  CreateTestRunRequest,
  RecordTestResultRequest,
  TestRunCounts,
  TestRunDetail,
  UpdateTestRunRequest,
} from "../types";
import { type TestRunFilters, testRunKeys } from "./query-keys";

export function useTestRunsList(projectId: string, filters: TestRunFilters) {
  return useQuery({
    queryKey: testRunKeys.list(projectId, filters),
    queryFn: () => testRunsApi.list(projectId, filters),
    enabled: Boolean(projectId),
  });
}

export function useTestRunDetail(projectId: string, runId: string) {
  return useQuery({
    queryKey: testRunKeys.detail(projectId, runId),
    queryFn: () => testRunsApi.getById(projectId, runId),
    enabled: Boolean(projectId && runId),
  });
}

export function useCreateTestRun(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: CreateTestRunRequest) => testRunsApi.create(projectId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: testRunKeys.all(projectId) });
    },
  });
}

export function useUpdateTestRun(projectId: string, runId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: UpdateTestRunRequest) => testRunsApi.update(projectId, runId, body),
    onSuccess: (updated) => {
      queryClient.setQueryData(testRunKeys.detail(projectId, runId), updated);
      void queryClient.invalidateQueries({ queryKey: testRunKeys.all(projectId) });
    },
  });
}

export function useCompleteTestRun(projectId: string, runId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: CompleteTestRunRequest) => testRunsApi.complete(projectId, runId, body),
    onSuccess: (updated) => {
      queryClient.setQueryData(testRunKeys.detail(projectId, runId), updated);
      void queryClient.invalidateQueries({ queryKey: testRunKeys.all(projectId) });
    },
  });
}

function recomputeCounts(results: TestRunDetail["results"]): TestRunCounts {
  const counts: TestRunCounts = {
    total: results.length,
    untested: 0,
    pass: 0,
    fail: 0,
    blocked: 0,
    skipped: 0,
  };
  for (const r of results) {
    if (r.status === "UNTESTED") counts.untested += 1;
    else if (r.status === "PASS") counts.pass += 1;
    else if (r.status === "FAIL") counts.fail += 1;
    else if (r.status === "BLOCKED") counts.blocked += 1;
    else if (r.status === "SKIPPED") counts.skipped += 1;
  }
  return counts;
}

export function useRecordTestResult(projectId: string, runId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ resultId, body }: { resultId: string; body: RecordTestResultRequest }) =>
      testRunsApi.recordResult(projectId, resultId, body),
    onMutate: async ({ resultId, body }) => {
      const detailKey = testRunKeys.detail(projectId, runId);
      await queryClient.cancelQueries({ queryKey: detailKey });

      const previousDetail = queryClient.getQueryData<TestRunDetail>(detailKey);
      if (previousDetail) {
        const nextResults = previousDetail.results.map((item) => {
          if (item.id !== resultId) return item;
          return {
            ...item,
            status: body.status,
            stepResults: body.stepResults,
            stepsSnapshot: item.testCaseSnapshot.steps,
            actualNotes: body.actualNotes ?? item.actualNotes,
            environment: body.environment !== undefined ? body.environment : item.environment,
            executedAt: new Date().toISOString(),
          };
        });

        queryClient.setQueryData<TestRunDetail>(detailKey, {
          ...previousDetail,
          status: previousDetail.status === "PLANNED" ? "IN_PROGRESS" : previousDetail.status,
          results: nextResults,
          counts: recomputeCounts(nextResults),
        });
      }

      return { previousDetail };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousDetail) {
        queryClient.setQueryData(testRunKeys.detail(projectId, runId), context.previousDetail);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: testRunKeys.detail(projectId, runId) });
      void queryClient.invalidateQueries({ queryKey: testRunKeys.all(projectId) });
    },
  });
}
