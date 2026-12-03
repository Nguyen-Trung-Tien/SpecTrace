"use client";

import { testCaseKeys } from "@/features/test-cases/hooks/query-keys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requirementsApi } from "../api/requirements.api";
import type { CreateRequirementRequest, UpdateRequirementRequest } from "../types";
import { type RequirementFilters, requirementKeys } from "./query-keys";

export function useRequirementsList(projectId: string, filters: RequirementFilters) {
  return useQuery({
    queryKey: requirementKeys.list(projectId, filters),
    queryFn: () => requirementsApi.list(projectId, filters),
    enabled: Boolean(projectId),
  });
}

export function useRequirementDetail(projectId: string, reqId: string | null) {
  return useQuery({
    queryKey: requirementKeys.detail(projectId, reqId ?? ""),
    queryFn: () => requirementsApi.getById(projectId, reqId ?? ""),
    enabled: Boolean(projectId && reqId),
  });
}

export function useRequirementVersions(projectId: string, reqId: string | null) {
  return useQuery({
    queryKey: requirementKeys.versions(projectId, reqId ?? ""),
    queryFn: () => requirementsApi.listVersions(projectId, reqId ?? ""),
    enabled: Boolean(projectId && reqId),
  });
}

export function useCreateRequirement(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateRequirementRequest) => requirementsApi.create(projectId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: requirementKeys.all(projectId) });
    },
  });
}

export function useUpdateRequirement(projectId: string, reqId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateRequirementRequest) => requirementsApi.update(projectId, reqId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: requirementKeys.all(projectId) });
      void queryClient.invalidateQueries({ queryKey: testCaseKeys.all(projectId) });
    },
  });
}

export function useDeleteRequirement(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reqId: string) => requirementsApi.remove(projectId, reqId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: requirementKeys.all(projectId) });
      void queryClient.invalidateQueries({ queryKey: testCaseKeys.all(projectId) });
    },
  });
}
