"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import type { ProjectSummary } from "@spectrace/shared";
import { useQuery } from "@tanstack/react-query";
import { Bug, Columns3, Plus, Search, Table2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useBugsList } from "../hooks/use-bugs";
import { BugDrawer } from "./bug-drawer";
import { BugsKanban } from "./bugs-kanban";
import { BugsTable } from "./bugs-table";
import { CreateBugDialog } from "./create-bug-dialog";

interface BugsWorkspaceProps {
  projectId: string;
}

export function BugsWorkspace({ projectId }: BugsWorkspaceProps) {
  const t = useTranslations("bugs");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const view = searchParams.get("view") === "kanban" ? "kanban" : "table";
  const drawerId = searchParams.get("drawerId");
  const q = searchParams.get("q") ?? "";
  const status = searchParams.get("status") ?? "";
  const severity = searchParams.get("severity") ?? "";
  const page = Number(searchParams.get("page") ?? "1") || 1;
  const limit = view === "kanban" ? 100 : 20;

  const [createOpen, setCreateOpen] = useState(false);

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiClient.get<ProjectSummary[]>("/projects"),
  });
  const currentRole = projects?.find((p) => p.id === projectId)?.myRole ?? "VIEWER";

  const { data, isLoading, isError, refetch } = useBugsList(projectId, {
    page,
    limit,
    q: q || undefined,
    status: status || undefined,
    severity: severity || undefined,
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

  const bugs = data?.items ?? [];
  const pagination = data?.pagination;
  const canCreate = currentRole !== "VIEWER";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-primary">{t("title")}</h1>
          <p className="text-xs text-secondary">{t("subtitle")}</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-border-subtle bg-surface p-0.5">
            <Button
              size="sm"
              variant={view === "table" ? "default" : "ghost"}
              onClick={() => updateParams({ view: "table", page: "1" })}
            >
              <Table2 className="mr-1.5 h-3.5 w-3.5" />
              {t("tableView")}
            </Button>
            <Button
              size="sm"
              variant={view === "kanban" ? "default" : "ghost"}
              onClick={() => updateParams({ view: "kanban", page: "1" })}
            >
              <Columns3 className="mr-1.5 h-3.5 w-3.5" />
              {t("boardView")}
            </Button>
          </div>

          {canCreate && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              {t("newBug")}
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-surface p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-secondary" />
          <Input
            value={q}
            onChange={(e) => updateParams({ q: e.target.value, page: "1" })}
            placeholder={t("searchPlaceholder")}
            className="pl-8"
          />
        </div>

        {view === "table" && (
          <select
            value={status}
            onChange={(e) => updateParams({ status: e.target.value, page: "1" })}
            className="h-9 rounded-md border border-border-subtle bg-canvas px-2.5 text-sm text-primary"
          >
            <option value="">{tCommon("all")}</option>
            <option value="OPEN">{tCommon("enums.bugStatus.OPEN")}</option>
            <option value="IN_PROGRESS">{tCommon("enums.bugStatus.IN_PROGRESS")}</option>
            <option value="FIXED">{tCommon("enums.bugStatus.FIXED")}</option>
            <option value="VERIFIED">{tCommon("enums.bugStatus.VERIFIED")}</option>
            <option value="REOPENED">{tCommon("enums.bugStatus.REOPENED")}</option>
            <option value="WONT_FIX">{tCommon("enums.bugStatus.WONT_FIX")}</option>
            <option value="CLOSED">{tCommon("enums.bugStatus.CLOSED")}</option>
          </select>
        )}

        <select
          value={severity}
          onChange={(e) => updateParams({ severity: e.target.value, page: "1" })}
          className="h-9 rounded-md border border-border-subtle bg-canvas px-2.5 text-sm text-primary"
        >
          <option value="">{tCommon("all")}</option>
          <option value="BLOCKER">{tCommon("enums.bugSeverity.BLOCKER")}</option>
          <option value="CRITICAL">{tCommon("enums.bugSeverity.CRITICAL")}</option>
          <option value="MAJOR">{tCommon("enums.bugSeverity.MAJOR")}</option>
          <option value="MINOR">{tCommon("enums.bugSeverity.MINOR")}</option>
          <option value="TRIVIAL">{tCommon("enums.bugSeverity.TRIVIAL")}</option>
        </select>
      </div>

      {/* Content states */}
      {isLoading ? (
        <div className="space-y-2 rounded-lg border border-border-subtle bg-surface p-4">
          {["sk-1", "sk-2", "sk-3", "sk-4"].map((id) => (
            <div key={id} className="h-11 w-full animate-pulse rounded bg-elevated" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-lg border border-danger/40 bg-danger-bg p-6 text-center">
          <p className="text-sm font-medium text-danger">{tCommon("somethingWentWrong")}</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => void refetch()}>
            {tCommon("retry")}
          </Button>
        </div>
      ) : bugs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border-subtle bg-surface py-12 text-center">
          <Bug className="mb-2 h-8 w-8 text-secondary" />
          <p className="text-sm font-medium text-primary">{t("emptyTitle")}</p>
        </div>
      ) : view === "kanban" ? (
        <BugsKanban
          projectId={projectId}
          bugs={bugs}
          currentRole={currentRole}
          onSelectBug={(id) => updateParams({ drawerId: id })}
        />
      ) : (
        <>
          <BugsTable bugs={bugs} onSelectBug={(id) => updateParams({ drawerId: id })} />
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

      <BugDrawer
        projectId={projectId}
        bugId={drawerId}
        currentRole={currentRole}
        onClose={() => updateParams({ drawerId: null })}
      />

      <CreateBugDialog
        projectId={projectId}
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(id) => updateParams({ drawerId: id })}
      />
    </div>
  );
}
