"use client";

import { useQuery } from "@tanstack/react-query";
import {
  type TraceabilityQueryParams,
  getDashboardMetrics,
  getTraceabilityMatrix,
} from "../api/traceability.api";

export function useTraceabilityMatrix(projectId: string, params: TraceabilityQueryParams) {
  return useQuery({
    queryKey: ["traceability", projectId, params],
    queryFn: () => getTraceabilityMatrix(projectId, params),
    enabled: Boolean(projectId),
  });
}

export function useDashboardMetrics(projectId: string) {
  return useQuery({
    queryKey: ["dashboard", projectId],
    queryFn: () => getDashboardMetrics(projectId),
    enabled: Boolean(projectId),
  });
}
