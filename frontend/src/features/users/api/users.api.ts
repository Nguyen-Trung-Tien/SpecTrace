import { apiClient } from "@/lib/api-client";
import type {
  AdminUserSummary,
  CreateUserRequest,
  PaginationMeta,
  UpdateUserStatusRequest,
} from "@spectrace/shared";

export interface UsersQueryParams {
  page?: number;
  limit?: number;
  q?: string;
  isActive?: "true" | "false";
}

export async function listUsers(
  params: UsersQueryParams = {},
): Promise<{ items: AdminUserSummary[]; pagination: PaginationMeta }> {
  const search = new URLSearchParams();
  if (params.page) search.set("page", String(params.page));
  if (params.limit) search.set("limit", String(params.limit));
  if (params.q) search.set("q", params.q);
  if (params.isActive) search.set("isActive", params.isActive);
  const qs = search.toString();
  return apiClient.getPaginated<AdminUserSummary[]>(`/users${qs ? `?${qs}` : ""}`);
}

export async function createUser(payload: CreateUserRequest): Promise<AdminUserSummary> {
  return apiClient.post<AdminUserSummary>("/users", payload);
}

export async function updateUserStatus(
  userId: string,
  payload: UpdateUserStatusRequest,
): Promise<AdminUserSummary> {
  return apiClient.patch<AdminUserSummary>(`/users/${userId}/status`, payload);
}
