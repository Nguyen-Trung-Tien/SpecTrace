import { apiClient } from "@/lib/api-client";
import type { ProjectSearchItem } from "@spectrace/shared";

export async function searchProject(
  projectId: string,
  q: string,
  limit = 15,
): Promise<ProjectSearchItem[]> {
  const search = new URLSearchParams({ q, limit: String(limit) });
  return apiClient.get<ProjectSearchItem[]>(`/projects/${projectId}/search?${search.toString()}`);
}
