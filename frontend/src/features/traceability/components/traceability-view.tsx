"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslateError } from "@/lib/i18n-helpers";
import { cn } from "@/lib/utils";
import type { TraceabilityFilter } from "@spectrace/shared";
import { AlertTriangle, Download, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { exportTraceabilityCsv } from "../api/traceability.api";
import { useTraceabilityMatrix } from "../hooks/use-traceability";

const FILTER_TABS: Array<{ value: TraceabilityFilter; label: string }> = [
  { value: "all", label: "All Requirements" },
  { value: "uncovered", label: "Uncovered (0 TC)" },
  { value: "stale", label: "Impacted / Stale" },
  { value: "failing", label: "Failing / Open Bugs" },
];

export function TraceabilityView({ projectId }: { projectId: string }) {
  const t = useTranslations("matrix");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawFilter = searchParams.get("filter");
  const activeFilter: TraceabilityFilter =
    rawFilter === "uncovered" || rawFilter === "stale" || rawFilter === "failing"
      ? rawFilter
      : "all";
  const urlQuery = searchParams.get("q") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [searchInput, setSearchInput] = useState(urlQuery);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setSearchInput(urlQuery);
  }, [urlQuery]);

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (!value || value === "all" || (key === "page" && value === "1")) {
          next.delete(key);
        } else {
          next.set(key, value);
        }
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname, router, searchParams],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== urlQuery) {
        updateParams({ q: searchInput.trim() || null, page: "1" });
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput, urlQuery, updateParams]);

  const { data, isLoading, isError, error } = useTraceabilityMatrix(projectId, {
    filter: activeFilter,
    q: urlQuery || undefined,
    page,
    limit: 20,
  });

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportTraceabilityCsv(projectId, {
        filter: activeFilter,
        q: urlQuery || undefined,
      });
      toast.success("CSV");
    } catch (err) {
      toast.error(translateError(err));
    } finally {
      setExporting(false);
    }
  };

  const rows = data?.items ?? [];
  const pagination = data?.pagination;

  const getFilterLabel = (value: TraceabilityFilter) => {
    switch (value) {
      case "all":
        return tCommon("all");
      case "uncovered":
        return t("filterUncovered");
      case "stale":
        return t("filterDrift");
      case "failing":
        return t("openBugsColumn");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-primary">{t("title")}</h1>
          <p className="text-xs text-secondary">{t("subtitle")}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleExport}
          disabled={exporting}
          className="gap-1.5"
        >
          <Download className="h-3.5 w-3.5" />
          {exporting ? tCommon("loading") : "CSV"}
        </Button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => updateParams({ filter: tab.value, page: "1" })}
              className={cn(
                "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                activeFilter === tab.value
                  ? "border-accent bg-accent-subtle text-accent"
                  : "border-border-subtle bg-surface text-secondary hover:bg-hover hover:text-primary",
              )}
            >
              {getFilterLabel(tab.value)}
            </button>
          ))}
        </div>

        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={tCommon("search")}
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      {isError && (
        <div className="rounded-lg border border-danger/40 bg-danger-bg p-4 text-sm text-danger">
          {translateError(error)}
        </div>
      )}

      {/* Matrix Table */}
      <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border-subtle bg-elevated text-[11px] font-semibold uppercase tracking-wider text-secondary">
              <th className="min-w-[200px] px-4 py-3">{t("requirementColumn")}</th>
              <th className="min-w-[200px] px-4 py-3">{t("linkedTestCasesColumn")}</th>
              <th className="whitespace-nowrap px-4 py-3">{t("latestRunColumn")}</th>
              <th className="whitespace-nowrap px-4 py-3">{t("openBugsColumn")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {isLoading ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-muted">
                  {tCommon("loading")}
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-muted">
                  {t("emptyTitle")}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="align-top hover:bg-hover/40">
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/projects/${projectId}/requirements?selected=${row.id}`}
                          className="font-mono font-semibold text-accent hover:underline"
                        >
                          {row.code}
                        </Link>
                        <Badge variant="neutral" className="font-mono text-[10px]">
                          v{row.version}
                        </Badge>
                        {row.coverageStatus === "UNCOVERED" && (
                          <Badge variant="warning" className="text-[10px]">
                            {t("uncovered")}
                          </Badge>
                        )}
                      </div>
                      <span className="font-medium text-primary">{row.title}</span>
                      <div className="flex items-center gap-1.5 text-[11px] text-muted">
                        <span>{tCommon(`enums.requirementStatus.${row.status}`)}</span>
                        <span>•</span>
                        <span>{tCommon(`enums.priority.${row.priority}`)}</span>
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-3">
                    {row.testCases.length === 0 ? (
                      <span className="text-muted italic">{tCommon("none")}</span>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {row.testCases.map((tc) => (
                          <div key={tc.id} className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`/projects/${projectId}/test-cases?selected=${tc.id}`}
                              className="font-mono font-medium text-primary hover:text-accent hover:underline"
                            >
                              {tc.code}
                            </Link>
                            <Badge
                              variant={
                                tc.status === "NEEDS_REVIEW"
                                  ? "warning"
                                  : tc.status === "READY"
                                    ? "success"
                                    : "neutral"
                              }
                              className="text-[10px]"
                            >
                              {tCommon(`enums.testCaseStatus.${tc.status}`)}
                            </Badge>
                            {tc.hasVersionDrift && (
                              <Badge variant="warning" className="gap-1 font-mono text-[10px]">
                                <AlertTriangle className="h-3 w-3" />
                                {t("driftWarning", {
                                  linked: tc.linkedReqVersion ?? 1,
                                  current: row.version,
                                })}
                              </Badge>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    {row.testCases.length === 0 ? (
                      <span className="text-muted">—</span>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {row.testCases.map((tc) =>
                          tc.latestResult ? (
                            <div key={tc.id} className="flex items-center gap-1.5">
                              <Badge
                                variant={
                                  tc.latestResult.status === "PASS"
                                    ? "success"
                                    : tc.latestResult.status === "FAIL"
                                      ? "danger"
                                      : tc.latestResult.status === "BLOCKED"
                                        ? "warning"
                                        : "neutral"
                                }
                                className="font-mono text-[10px]"
                              >
                                {tCommon(`enums.testResultStatus.${tc.latestResult.status}`)}
                              </Badge>
                              <Link
                                href={`/projects/${projectId}/test-runs/${tc.latestResult.testRunId}`}
                                className="font-mono text-[11px] text-secondary hover:text-accent hover:underline"
                              >
                                {tc.latestResult.testRunCode}
                              </Link>
                            </div>
                          ) : (
                            <span key={tc.id} className="font-mono text-[11px] text-muted">
                              {tCommon("enums.testResultStatus.UNTESTED")}
                            </span>
                          ),
                        )}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    {row.activeBugs.length === 0 ? (
                      <span className="text-muted">{tCommon("none")}</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {row.activeBugs.map((bug) => (
                          <Link
                            key={bug.id}
                            href={`/projects/${projectId}/bugs?selected=${bug.id}`}
                          >
                            <Badge
                              variant="danger"
                              className="font-mono text-[10px] hover:opacity-85"
                            >
                              {bug.code} ({tCommon(`enums.bugStatus.${bug.status}`)})
                            </Badge>
                          </Link>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-secondary">
          <span>
            {tCommon("pageOf", { page: pagination.page, totalPages: pagination.totalPages })}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!pagination.hasPrevPage}
              onClick={() => updateParams({ page: String(page - 1) })}
            >
              {tCommon("previous")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!pagination.hasNextPage}
              onClick={() => updateParams({ page: String(page + 1) })}
            >
              {tCommon("next")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
