import type { BugListQuery } from "@spectrace/shared";

export type BugFilters = Partial<BugListQuery>;

export const bugKeys = {
  all: (projectId: string) => ["projects", projectId, "bugs"] as const,
  list: (projectId: string, filters: BugFilters) =>
    [...bugKeys.all(projectId), "list", filters] as const,
  detail: (projectId: string, bugId: string) =>
    [...bugKeys.all(projectId), "detail", bugId] as const,
};
