import { Injectable } from "@nestjs/common";
import type {
  DashboardMetrics,
  PaginationMeta,
  TraceabilityExportQuery,
  TraceabilityFilter,
  TraceabilityQuery,
  TraceabilityRow,
} from "@spectrace/shared";
import { TraceabilityRepository } from "./traceability.repository.js";

export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = formulaSafe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function filterTraceabilityRows(
  rows: TraceabilityRow[],
  filter: TraceabilityFilter,
): TraceabilityRow[] {
  if (filter === "uncovered") {
    return rows.filter((row) => row.testCases.length === 0);
  }
  if (filter === "stale") {
    return rows.filter((row) =>
      row.testCases.some((tc) => tc.status === "NEEDS_REVIEW" || tc.hasVersionDrift),
    );
  }
  if (filter === "failing") {
    return rows.filter(
      (row) =>
        row.activeBugs.length > 0 ||
        row.testCases.some(
          (tc) => tc.latestResult?.status === "FAIL" || tc.latestResult?.status === "BLOCKED",
        ),
    );
  }
  return rows;
}

@Injectable()
export class TraceabilityService {
  constructor(private readonly traceabilityRepository: TraceabilityRepository) {}

  async getMatrix(
    projectId: string,
    query: TraceabilityQuery,
  ): Promise<{ items: TraceabilityRow[]; pagination: PaginationMeta }> {
    const allRows = await this.traceabilityRepository.getMatrixRows(projectId, query.q);
    const filtered = filterTraceabilityRows(allRows, query.filter);

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const offset = (query.page - 1) * query.limit;
    const pagedItems = filtered.slice(offset, offset + query.limit);

    return {
      items: pagedItems,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1,
      },
    };
  }

  async exportCsv(projectId: string, query: TraceabilityExportQuery): Promise<string> {
    const allRows = await this.traceabilityRepository.getMatrixRows(projectId, query.q);
    const filtered = filterTraceabilityRows(allRows, query.filter);

    const headers = [
      "Requirement Code",
      "Requirement Title",
      "Status",
      "Priority",
      "Version",
      "Coverage Status",
      "Linked Test Cases",
      "Latest Executions",
      "Active Bugs",
    ];

    const lines = [headers.map((h) => escapeCsvCell(h)).join(",")];

    for (const row of filtered) {
      const tcSummary = row.testCases
        .map(
          (tc) =>
            `${tc.code} (${tc.status}${tc.hasVersionDrift ? `, v${tc.linkedReqVersion}->v${row.version}` : ""})`,
        )
        .join("; ");

      const execSummary = row.testCases
        .map((tc) =>
          tc.latestResult
            ? `${tc.code}: ${tc.latestResult.status} (${tc.latestResult.testRunCode})`
            : `${tc.code}: UNTESTED`,
        )
        .join("; ");

      const bugSummary = row.activeBugs
        .map((b) => `${b.code} (${b.status}/${b.severity})`)
        .join("; ");

      lines.push(
        [
          escapeCsvCell(row.code),
          escapeCsvCell(row.title),
          escapeCsvCell(row.status),
          escapeCsvCell(row.priority),
          escapeCsvCell(`v${row.version}`),
          escapeCsvCell(row.coverageStatus),
          escapeCsvCell(tcSummary),
          escapeCsvCell(execSummary),
          escapeCsvCell(bugSummary),
        ].join(","),
      );
    }

    return `\uFEFF${lines.join("\r\n")}`;
  }

  async getDashboardMetrics(projectId: string): Promise<DashboardMetrics> {
    return this.traceabilityRepository.getDashboardMetrics(projectId);
  }
}
