"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import type { ProjectSummary } from "@spectrace/shared";
import { useQuery } from "@tanstack/react-query";
import { Bug, Columns3, Plus, Search, Table2 } from "lucide-react";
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
          <h1 className="text-xl font-semibold tracking-tight text-primary">Bugs</h1>
          <p className="text-xs text-secondary">
            Track defects linked to failed test runs and manage lifecycle transitions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-border-subtle bg-surface p-0.5">
            <Button
              size="sm"
              variant={view === "table" ? "default" : "ghost"}
              onClick={() => updateParams({ view: "table", page: "1" })}
            >
              <Table2 className="mr-1.5 h-3.5 w-3.5" />
              Table
            </Button>
            <Button
              size="sm"
              variant={view === "kanban" ? "default" : "ghost"}
              onClick={() => updateParams({ view: "kanban", page: "1" })}
            >
              <Columns3 className="mr-1.5 h-3.5 w-3.5" />
              Kanban
            </Button>
          </div>

          {canCreate && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Report Bug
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
            placeholder="Search by SPC-BUG-XXX or title..."
            className="pl-8"
          />
        </div>

        {view === "table" && (
          <select
            value={status}
            onChange={(e) => updateParams({ status: e.target.value, page: "1" })}
            className="h-9 rounded-md border border-border-subtle bg-canvas px-2.5 text-sm text-primary"
          >
            <option value="">All Statuses</option>
            <option value="OPEN">OPEN</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="FIXED">FIXED</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="REOPENED">REOPENED</option>
            <option value="WONT_FIX">WONT_FIX</option>
            <option value="CLOSED">CLOSED</option>
          </select>
        )}

        <select
          value={severity}
          onChange={(e) => updateParams({ severity: e.target.value, page: "1" })}
          className="h-9 rounded-md border border-border-subtle bg-canvas px-2.5 text-sm text-primary"
        >
          <option value="">All Severities</option>
          <option value="BLOCKER">BLOCKER</option>
          <option value="CRITICAL">CRITICAL</option>
          <option value="MAJOR">MAJOR</option>
          <option value="MINOR">MINOR</option>
          <option value="TRIVIAL">TRIVIAL</option>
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
          <p className="text-sm font-medium text-danger">Failed to load bugs.</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      ) : bugs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border-subtle bg-surface py-12 text-center">
          <Bug className="mb-2 h-8 w-8 text-secondary" />
          <p className="text-sm font-medium text-primary">
            {q || status || severity ? "No bugs match your filters" : "No bugs reported yet"}
          </p>
          <p className="mt-1 text-xs text-secondary">
            {q || status || severity
              ? "Try clearing your search or severity filters."
              : "Report a bug manually or create one directly from a FAIL test result."}
          </p>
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
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!pagination.hasPrevPage}
                  onClick={() => updateParams({ page: String(page - 1) })}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!pagination.hasNextPage}
                  onClick={() => updateParams({ page: String(page + 1) })}
                >
                  Next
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
