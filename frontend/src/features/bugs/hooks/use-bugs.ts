"use client";

import type { PaginatedResult } from "@/lib/api-client";
import { apiClient } from "@/lib/api-client";
import type { ProjectMember } from "@spectrace/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { testRunKeys } from "../../test-runs/hooks/query-keys";
import { bugsApi } from "../api/bugs.api";
import type {
  BugDetail,
  BugSummary,
  CreateBugFromResultRequest,
  CreateBugRequest,
  TransitionBugRequest,
  UpdateBugRequest,
} from "../types";
import { type BugFilters, bugKeys } from "./query-keys";

export function useBugsList(projectId: string, filters: BugFilters) {
  return useQuery({
    queryKey: bugKeys.list(projectId, filters),
    queryFn: () => bugsApi.list(projectId, filters),
    enabled: Boolean(projectId),
  });
}

export function useBugDetail(projectId: string, bugId: string | null) {
  return useQuery({
    queryKey: bugKeys.detail(projectId, bugId ?? ""),
    queryFn: () => bugsApi.getById(projectId, bugId as string),
    enabled: Boolean(projectId && bugId),
  });
}

export function useProjectMembers(projectId: string) {
  return useQuery({
    queryKey: ["projects", projectId, "members"] as const,
    queryFn: () => apiClient.get<ProjectMember[]>(`/projects/${projectId}/members`),
    enabled: Boolean(projectId),
  });
}

export function useCreateBug(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: CreateBugRequest) => bugsApi.create(projectId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bugKeys.all(projectId) });
    },
  });
}

export function useCreateBugFromResult(projectId: string, runId?: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ resultId, body }: { resultId: string; body: CreateBugFromResultRequest }) =>
      bugsApi.createFromResult(projectId, resultId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bugKeys.all(projectId) });
      if (runId) {
        void queryClient.invalidateQueries({ queryKey: testRunKeys.detail(projectId, runId) });
      }
      void queryClient.invalidateQueries({ queryKey: testRunKeys.all(projectId) });
    },
  });
}

export function useUpdateBug(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bugId, body }: { bugId: string; body: UpdateBugRequest }) =>
      bugsApi.update(projectId, bugId, body),
    onSuccess: (updated) => {
      queryClient.setQueryData(bugKeys.detail(projectId, updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: bugKeys.all(projectId) });
    },
  });
}

export function useTransitionBug(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bugId, body }: { bugId: string; body: TransitionBugRequest }) =>
      bugsApi.transition(projectId, bugId, body),
    onMutate: async ({ bugId, body }) => {
      await queryClient.cancelQueries({ queryKey: bugKeys.all(projectId) });

      const previousLists = queryClient.getQueriesData<PaginatedResult<BugSummary[]>>({
        queryKey: bugKeys.all(projectId),
      });
      const previousDetail = queryClient.getQueryData<BugDetail>(bugKeys.detail(projectId, bugId));

      queryClient.setQueriesData<PaginatedResult<BugSummary[]>>(
        { queryKey: bugKeys.all(projectId) },
        (old) => {
          if (!old || !Array.isArray(old.items)) return old;
          return {
            ...old,
            items: old.items.map((item) =>
              item.id === bugId
                ? {
                    ...item,
                    status: body.toStatus,
                    version: item.version + 1,
                  }
                : item,
            ),
          };
        },
      );

      if (previousDetail) {
        queryClient.setQueryData<BugDetail>(bugKeys.detail(projectId, bugId), {
          ...previousDetail,
          status: body.toStatus,
          version: previousDetail.version + 1,
        });
      }

      return { previousLists, previousDetail };
    },
    onError: (_err, { bugId }, context) => {
      if (context?.previousLists) {
        for (const [key, data] of context.previousLists) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.previousDetail) {
        queryClient.setQueryData(bugKeys.detail(projectId, bugId), context.previousDetail);
      }
    },
    onSettled: (_data, _err, { bugId }) => {
      void queryClient.invalidateQueries({ queryKey: bugKeys.detail(projectId, bugId) });
      void queryClient.invalidateQueries({ queryKey: bugKeys.all(projectId) });
    },
  });
}

export function useDeleteBug(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (bugId: string) => bugsApi.remove(projectId, bugId),
    onSuccess: (_data, bugId) => {
      queryClient.removeQueries({ queryKey: bugKeys.detail(projectId, bugId) });
      void queryClient.invalidateQueries({ queryKey: bugKeys.all(projectId) });
    },
  });
}
