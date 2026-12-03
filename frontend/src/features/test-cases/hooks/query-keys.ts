import type { TestCaseListQuery } from "@spectrace/shared";

export type TestCaseFilters = Partial<TestCaseListQuery>;

export const testCaseKeys = {
  all: (projectId: string) => ["projects", projectId, "test-cases"] as const,
  list: (projectId: string, filters: TestCaseFilters) =>
    [...testCaseKeys.all(projectId), "list", filters] as const,
  detail: (projectId: string, tcId: string) =>
    [...testCaseKeys.all(projectId), "detail", tcId] as const,
};
