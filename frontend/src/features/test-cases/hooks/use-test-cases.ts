"use client";

import { requirementKeys } from "@/features/requirements/hooks/query-keys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { testCasesApi } from "../api/test-cases.api";
import type { CreateTestCaseRequest, UpdateTestCaseRequest } from "../types";
import { type TestCaseFilters, testCaseKeys } from "./query-keys";

export function useTestCasesList(projectId: string, filters: TestCaseFilters) {
  return useQuery({
    queryKey: testCaseKeys.list(projectId, filters),
    queryFn: () => testCasesApi.list(projectId, filters),
    enabled: Boolean(projectId),
  });
}

export function useTestCaseDetail(projectId: string, tcId: string | null) {
  return useQuery({
    queryKey: testCaseKeys.detail(projectId, tcId ?? ""),
    queryFn: () => testCasesApi.getById(projectId, tcId ?? ""),
    enabled: Boolean(projectId && tcId),
  });
}

export function useCreateTestCase(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTestCaseRequest) => testCasesApi.create(projectId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: testCaseKeys.all(projectId) });
      void queryClient.invalidateQueries({ queryKey: requirementKeys.all(projectId) });
    },
  });
}

export function useUpdateTestCase(projectId: string, tcId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateTestCaseRequest) => testCasesApi.update(projectId, tcId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: testCaseKeys.all(projectId) });
    },
  });
}

export function useDeleteTestCase(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tcId: string) => testCasesApi.remove(projectId, tcId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: testCaseKeys.all(projectId) });
      void queryClient.invalidateQueries({ queryKey: requirementKeys.all(projectId) });
    },
  });
}

export function useLinkRequirement(projectId: string, tcId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requirementId: string) =>
      testCasesApi.linkRequirement(projectId, tcId, { requirementId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: testCaseKeys.all(projectId) });
      void queryClient.invalidateQueries({ queryKey: requirementKeys.all(projectId) });
    },
  });
}

export function useUnlinkRequirement(projectId: string, tcId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reqId: string) => testCasesApi.unlinkRequirement(projectId, tcId, reqId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: testCaseKeys.all(projectId) });
      void queryClient.invalidateQueries({ queryKey: requirementKeys.all(projectId) });
    },
  });
}

export function useAcknowledgeReview(projectId: string, tcId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => testCasesApi.acknowledgeReview(projectId, tcId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: testCaseKeys.all(projectId) });
      void queryClient.invalidateQueries({ queryKey: requirementKeys.all(projectId) });
    },
  });
}
