"use client";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import type { ProjectSummary } from "@spectrace/shared";
import { useQuery } from "@tanstack/react-query";
import { Play, Plus, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useTestRunsList } from "../hooks/use-test-runs";
import type { TestRunCounts, TestRunStatus } from "../types";
import { CreateTestRunDialog } from "./create-test-run-dialog";

const RUN_STATUS_VARIANTS: Record<TestRunStatus, BadgeProps["variant"]> = {
  PLANNED: "neutral",
  IN_PROGRESS: "info",
  COMPLETED: "success",
  ABORTED: "danger",
};

export function TestRunProgressBar({ counts }: { counts: TestRunCounts }) {
  const tCommon = useTranslations("common");
  const total = counts.total || 1;
  const passPct = (counts.pass / total) * 100;
  const failPct = (counts.fail / total) * 100;
  const blockedPct = (counts.blocked / total) * 100;
  const skippedPct = (counts.skipped / total) * 100;

  return (
    <div className="space-y-1">
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-elevated">
        {passPct > 0 && <div className="bg-success" style={{ width: `${passPct}%` }} />}
        {failPct > 0 && <div className="bg-danger" style={{ width: `${failPct}%` }} />}
        {blockedPct > 0 && <div className="bg-warning" style={{ width: `${blockedPct}%` }} />}
        {skippedPct > 0 && <div className="bg-secondary/50" style={{ width: `${skippedPct}%` }} />}
      </div>
      <div className="flex items-center gap-2 text-[11px] text-secondary">
        <span className="text-success">
          {counts.pass} {tCommon("enums.testResultStatus.PASS")}
        </span>
        <span className="text-danger">
          {counts.fail} {tCommon("enums.testResultStatus.FAIL")}
        </span>
        <span>
          {counts.untested} {tCommon("enums.testResultStatus.UNTESTED")}
        </span>
      </div>
    </div>
  );
}

export function TestRunsList({ projectId }: { projectId: string }) {
  const t = useTranslations("testRuns");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const status = searchParams.get("status") ?? "";
  const page = Number(searchParams.get("page") ?? "1") || 1;
  const [createOpen, setCreateOpen] = useState(false);

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiClient.get<ProjectSummary[]>("/projects"),
  });
  const currentRole = projects?.find((p) => p.id === projectId)?.myRole ?? "VIEWER";
  const canCreate = currentRole === "ADMIN" || currentRole === "QA";

  const { data, isLoading, isError, refetch } = useTestRunsList(projectId, {
    page,
    limit: 20,
    q: q || undefined,
    status: status || undefined,
  });

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const runs = data?.items ?? [];
  const pagination = data?.pagination;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-primary">{t("title")}</h1>
          <p className="text-xs text-secondary">{t("subtitle")}</p>
        </div>

        {canCreate && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            {t("newTestRun")}
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-surface p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-secondary" />
          <Input
            value={q}
            onChange={(e) => updateParams({ q: e.target.value, page: "1" })}
            placeholder={tCommon("search")}
            className="pl-8"
          />
        </div>

        <select
          value={status}
          onChange={(e) => updateParams({ status: e.target.value, page: "1" })}
          className="h-9 rounded-md border border-border-subtle bg-canvas px-2.5 text-sm text-primary"
        >
          <option value="">{tCommon("all")}</option>
          <option value="PLANNED">{tCommon("enums.testRunStatus.PLANNED")}</option>
          <option value="IN_PROGRESS">{tCommon("enums.testRunStatus.IN_PROGRESS")}</option>
          <option value="COMPLETED">{tCommon("enums.testRunStatus.COMPLETED")}</option>
          <option value="ABORTED">{tCommon("enums.testRunStatus.ABORTED")}</option>
        </select>
      </div>

      {isLoading ? (
        <div className="space-y-2 rounded-lg border border-border-subtle bg-surface p-4">
          {["sk-1", "sk-2", "sk-3"].map((id) => (
            <div key={id} className="h-14 w-full animate-pulse rounded bg-elevated" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-lg border border-danger/40 bg-danger-bg p-6 text-center">
          <p className="text-sm font-medium text-danger">{tCommon("somethingWentWrong")}</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => void refetch()}>
            {tCommon("retry")}
          </Button>
        </div>
      ) : runs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border-subtle bg-surface py-12 text-center">
          <Play className="mb-2 h-8 w-8 text-secondary" />
          <p className="text-sm font-medium text-primary">{t("emptyTitle")}</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border-subtle bg-elevated/60">
                  <th className="whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-secondary">
                    {t("codeColumn")}
                  </th>
                  <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-secondary">
                    {t("nameColumn")}
                  </th>
                  <th className="whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-secondary">
                    {t("statusColumn")}
                  </th>
                  <th className="whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-secondary">
                    {t("environmentColumn")}
                  </th>
                  <th className="min-w-[140px] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-secondary">
                    {t("progressColumn")}
                  </th>
                  <th className="whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-secondary">
                    {t("createdColumn")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {runs.map((run) => (
                  <tr
                    key={run.id}
                    tabIndex={0}
                    onClick={() => router.push(`/projects/${projectId}/test-runs/${run.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        router.push(`/projects/${projectId}/test-runs/${run.id}`);
                      }
                    }}
                    className="cursor-pointer transition-colors hover:bg-elevated/50"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-accent">
                      <Link
                        href={`/projects/${projectId}/test-runs/${run.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="hover:underline"
                      >
                        {run.code}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-medium text-primary">{run.name}</td>
                    <td className="px-4 py-3">
                      <Badge variant={RUN_STATUS_VARIANTS[run.status]}>
                        {tCommon(`enums.testRunStatus.${run.status}`)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-secondary">{run.environment ?? "—"}</td>
                    <td className="px-4 py-3">
                      <TestRunProgressBar counts={run.counts} />
                    </td>
                    <td className="px-4 py-3 text-xs text-secondary">{run.createdBy.fullName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-secondary">
              <span>
                {tCommon("pageOf", { page: pagination.page, totalPages: pagination.totalPages })}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!pagination.hasPrevPage}
                  onClick={() => updateParams({ page: String(page - 1) })}
                >
                  {tCommon("previous")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!pagination.hasNextPage}
                  onClick={() => updateParams({ page: String(page + 1) })}
                >
                  {tCommon("next")}
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <CreateTestRunDialog projectId={projectId} open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
