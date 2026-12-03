import type { TraceabilityRow } from "@spectrace/shared";
import { describe, expect, it, vi } from "vitest";
import {
  TraceabilityService,
  escapeCsvCell,
  filterTraceabilityRows,
} from "./traceability.service.js";

const SAMPLE_ROWS: TraceabilityRow[] = [
  {
    id: "01900000-0000-7000-8000-000000000001",
    code: "SPC-REQ-001",
    title: "=CMD|'/C calc'!A0",
    status: "APPROVED",
    priority: "HIGH",
    version: 1,
    coverageStatus: "UNCOVERED",
    testCases: [],
    activeBugs: [],
  },
  {
    id: "01900000-0000-7000-8000-000000000002",
    code: "SPC-REQ-002",
    title: "OAuth2 Token Refresh",
    status: "APPROVED",
    priority: "CRITICAL",
    version: 2,
    coverageStatus: "STALE",
    testCases: [
      {
        id: "01900000-0000-7000-8000-000000000011",
        code: "SPC-TC-001",
        title: "Verify token rotation",
        status: "NEEDS_REVIEW",
        linkedReqVersion: 1,
        hasVersionDrift: true,
        latestResult: {
          id: "01900000-0000-7000-8000-000000000021",
          status: "PASS",
          testRunId: "01900000-0000-7000-8000-000000000031",
          testRunCode: "SPC-TR-001",
          executedAt: "2026-12-01T10:00:00.000Z",
        },
      },
    ],
    activeBugs: [],
  },
  {
    id: "01900000-0000-7000-8000-000000000003",
    code: "SPC-REQ-003",
    title: "1-Click Bug Creation",
    status: "APPROVED",
    priority: "HIGH",
    version: 1,
    coverageStatus: "FAILING",
    testCases: [
      {
        id: "01900000-0000-7000-8000-000000000012",
        code: "SPC-TC-002",
        title: "Create bug from FAIL",
        status: "READY",
        linkedReqVersion: 1,
        hasVersionDrift: false,
        latestResult: {
          id: "01900000-0000-7000-8000-000000000022",
          status: "FAIL",
          testRunId: "01900000-0000-7000-8000-000000000031",
          testRunCode: "SPC-TR-001",
          executedAt: "2026-12-01T10:05:00.000Z",
        },
      },
    ],
    activeBugs: [
      {
        id: "01900000-0000-7000-8000-000000000041",
        code: "SPC-BUG-001",
        title: "Snapshot missing",
        status: "OPEN",
        severity: "CRITICAL",
      },
    ],
  },
];

describe("TraceabilityService", () => {
  it("escapes CSV formula injection characters (=, +, -, @)", () => {
    expect(escapeCsvCell("=CMD|'/C calc'!A0")).toBe(`"'=CMD|'/C calc'!A0"`);
    expect(escapeCsvCell("+SUM(A1:A2)")).toBe(`"'+SUM(A1:A2)"`);
    expect(escapeCsvCell("-1+1")).toBe(`"'-1+1"`);
    expect(escapeCsvCell("@evil")).toBe(`"'@evil"`);
    expect(escapeCsvCell('Normal "quoted" text')).toBe(`"Normal ""quoted"" text"`);
  });

  it("filters uncovered, stale, and failing rows accurately", () => {
    expect(filterTraceabilityRows(SAMPLE_ROWS, "all")).toHaveLength(3);
    expect(filterTraceabilityRows(SAMPLE_ROWS, "uncovered").map((r) => r.code)).toEqual([
      "SPC-REQ-001",
    ]);
    expect(filterTraceabilityRows(SAMPLE_ROWS, "stale").map((r) => r.code)).toEqual([
      "SPC-REQ-002",
    ]);
    expect(filterTraceabilityRows(SAMPLE_ROWS, "failing").map((r) => r.code)).toEqual([
      "SPC-REQ-003",
    ]);
  });

  it("exports UTF-8 BOM CSV with formula-safe escaping", async () => {
    const repo = {
      getMatrixRows: vi.fn().mockResolvedValue(SAMPLE_ROWS),
      getDashboardMetrics: vi.fn(),
    };
    const service = new TraceabilityService(repo as never);

    const csv = await service.exportCsv("proj-1", { filter: "all" });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain(`"'=CMD|'/C calc'!A0"`);
    expect(csv).toContain("SPC-BUG-001 (OPEN/CRITICAL)");
  });
});
