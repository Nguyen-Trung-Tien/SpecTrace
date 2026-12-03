import type { TestRunListQuery } from "@spectrace/shared";

export type TestRunFilters = Partial<TestRunListQuery>;

export const testRunKeys = {
  all: (projectId: string) => ["projects", projectId, "test-runs"] as const,
  list: (projectId: string, filters: TestRunFilters) =>
    [...testRunKeys.all(projectId), "list", filters] as const,
  detail: (projectId: string, runId: string) =>
    [...testRunKeys.all(projectId), "detail", runId] as const,
};
