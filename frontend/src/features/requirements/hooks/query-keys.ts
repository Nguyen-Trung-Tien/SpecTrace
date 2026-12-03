import type { RequirementListQuery } from "@spectrace/shared";

export type RequirementFilters = Partial<RequirementListQuery>;

export const requirementKeys = {
  all: (projectId: string) => ["projects", projectId, "requirements"] as const,
  list: (projectId: string, filters: RequirementFilters) =>
    [...requirementKeys.all(projectId), "list", filters] as const,
  detail: (projectId: string, reqId: string) =>
    [...requirementKeys.all(projectId), "detail", reqId] as const,
  versions: (projectId: string, reqId: string) =>
    [...requirementKeys.detail(projectId, reqId), "versions"] as const,
  compare: (projectId: string, reqId: string, from: number, to: number) =>
    [...requirementKeys.versions(projectId, reqId), "compare", from, to] as const,
};
