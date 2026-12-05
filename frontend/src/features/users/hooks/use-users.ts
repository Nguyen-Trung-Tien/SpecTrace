"use client";

import type { CreateUserRequest, UpdateUserStatusRequest } from "@spectrace/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type UsersQueryParams, createUser, listUsers, updateUserStatus } from "../api/users.api";

export const userQueryKeys = {
  all: ["users"] as const,
  list: (params: UsersQueryParams) => [...userQueryKeys.all, "list", params] as const,
};

export function useUsersList(params: UsersQueryParams = {}, enabled = true) {
  return useQuery({
    queryKey: userQueryKeys.list(params),
    queryFn: () => listUsers(params),
    enabled,
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateUserRequest) => createUser(payload),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: userQueryKeys.all });
      if (variables.projectId) {
        void queryClient.invalidateQueries({ queryKey: ["projects"] });
        void queryClient.invalidateQueries({
          queryKey: ["project-members", variables.projectId],
        });
      }
    },
  });
}

export function useUpdateUserStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: UpdateUserStatusRequest }) =>
      updateUserStatus(userId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: userQueryKeys.all });
    },
  });
}
