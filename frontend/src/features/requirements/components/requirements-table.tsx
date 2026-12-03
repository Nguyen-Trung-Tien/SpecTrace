"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import type { ProjectDetail, RequirementSummary } from "@spectrace/shared";
import { useQuery } from "@tanstack/react-query";
import { type ColumnDef, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { AlertTriangle, Plus, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useRequirementsList } from "../hooks/use-requirements";
import { CreateRequirementDialog } from "./create-requirement-dialog";
import { RequirementDrawer } from "./requirement-drawer";

interface RequirementsTableProps {
  projectId: string;
}

export function RequirementsTable({ projectId }: RequirementsTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? "20") || 20));
  const q = searchParams.get("q") ?? "";
  const status = searchParams.get("status") ?? "";
  const priority = searchParams.get("priority") ?? "";
  const uncoveredOnly = searchParams.get("uncoveredOnly") === "true";
  const drawerId = searchParams.get("drawerId");

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(updates)) {
        if (v === null || v === "") {
          next.delete(k);
        } else {
          next.set(k, v);
        }
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const { data: project } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => apiClient.get<ProjectDetail>(`/projects/${projectId}`),
  });

  const canEdit = project?.myRole === "ADMIN" || project?.myRole === "BA";

  const { data, isLoading, isError, error, refetch } = useRequirementsList(projectId, {
    page,
    limit,
    q: q || undefined,
    status: status || undefined,
    priority: priority || undefined,
    uncoveredOnly: uncoveredOnly || undefined,
  });

  const columns = useMemo<ColumnDef<RequirementSummary>[]>(
    () => [
      {
        accessorKey: "code",
        header: "Code",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-accent">{row.original.code}</span>
        ),
      },
      {
        accessorKey: "title",
        header: "Title",
        cell: ({ row }) => <span className="font-medium text-primary">{row.original.title}</span>,
      },
      {
        accessorKey: "version",
        header: "Ver",
        cell: ({ row }) => <Badge variant="accent">v{row.original.version}</Badge>,
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const s = row.original.status;
          const variant = s === "APPROVED" ? "success" : s === "REVIEW" ? "info" : "neutral";
          return <Badge variant={variant}>{s}</Badge>;
        },
      },
      {
        accessorKey: "priority",
        header: "Priority",
        cell: ({ row }) => {
          const p = row.original.priority;
          const variant = p === "CRITICAL" ? "danger" : p === "HIGH" ? "warning" : "neutral";
          return <Badge variant={variant}>{p}</Badge>;
        },
      },
      {
        id: "coverage",
        header: "Test Coverage",
        cell: ({ row }) => {
          const { linkedTestCaseCount, needsReviewCount } = row.original;
          if (linkedTestCaseCount === 0) {
            return <span className="text-xs text-muted">Uncovered</span>;
          }
          return (
            <div className="flex items-center gap-1.5 text-xs">
              <span>{linkedTestCaseCount} TC</span>
              {needsReviewCount > 0 && (
                <Badge variant="warning" className="gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  {needsReviewCount} review
                </Badge>
              )}
            </div>
          );
        },
      },
    ],
    [],
  );

  const table = useReactTable({
    data: data?.items ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const hasFilters = Boolean(q || status || priority || uncoveredOnly);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary">Requirements</h1>
          <p className="text-xs text-muted">
            Versioned specifications with automatic Test Case impact analysis.
          </p>
        </div>
        {canEdit && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Requirement
          </Button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-surface p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted" />
          <Input
            value={q}
            onChange={(e) => updateParams({ q: e.target.value, page: "1" })}
            placeholder="Search by code or title..."
            className="pl-8"
          />
        </div>

        <select
          value={status}
          onChange={(e) => updateParams({ status: e.target.value, page: "1" })}
          className="h-9 rounded-md border border-border-subtle bg-canvas px-2.5 text-xs text-primary"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">DRAFT</option>
          <option value="REVIEW">REVIEW</option>
          <option value="APPROVED">APPROVED</option>
          <option value="DEPRECATED">DEPRECATED</option>
        </select>

        <select
          value={priority}
          onChange={(e) => updateParams({ priority: e.target.value, page: "1" })}
          className="h-9 rounded-md border border-border-subtle bg-canvas px-2.5 text-xs text-primary"
        >
          <option value="">All Priorities</option>
          <option value="CRITICAL">CRITICAL</option>
          <option value="HIGH">HIGH</option>
          <option value="MEDIUM">MEDIUM</option>
          <option value="LOW">LOW</option>
        </select>

        <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-border-subtle bg-canvas px-2.5 py-2 text-xs text-secondary">
          <input
            type="checkbox"
            checked={uncoveredOnly}
            onChange={(e) =>
              updateParams({ uncoveredOnly: e.target.checked ? "true" : null, page: "1" })
            }
          />
          Uncovered only
        </label>

        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              updateParams({
                q: null,
                status: null,
                priority: null,
                uncoveredOnly: null,
                page: "1",
              })
            }
          >
            Reset
          </Button>
        )}
      </div>

      {/* Table States */}
      {isLoading ? (
        <div className="space-y-2 rounded-lg border border-border-subtle bg-surface p-4">
          {["sk-1", "sk-2", "sk-3", "sk-4", "sk-5", "sk-6"].map((id) => (
            <div key={id} className="h-10 w-full animate-pulse rounded bg-elevated" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-lg border border-danger/40 bg-danger-bg p-6 text-center text-sm text-danger">
          <p>{error instanceof Error ? error.message : "Failed to load requirements"}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-subtle bg-surface p-10 text-center">
          <p className="text-sm font-medium text-primary">
            {hasFilters ? "No requirements match your filters" : "No requirements created yet"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {hasFilters
              ? "Try clearing or adjusting your search filters."
              : "Create your first requirement to start tracking test coverage."}
          </p>
          {hasFilters ? (
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() =>
                updateParams({
                  q: null,
                  status: null,
                  priority: null,
                  uncoveredOnly: null,
                  page: "1",
                })
              }
            >
              Clear Filters
            </Button>
          ) : (
            canEdit && (
              <Button size="sm" className="mt-4" onClick={() => setCreateOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" />
                Create Requirement
              </Button>
            )
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-elevated text-xs uppercase text-muted">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((header) => (
                      <th key={header.id} className="px-4 py-2.5 font-medium">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    tabIndex={0}
                    onClick={() => updateParams({ drawerId: row.original.id })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        updateParams({ drawerId: row.original.id });
                      }
                    }}
                    className="cursor-pointer transition-colors hover:bg-hover focus:bg-hover focus:outline-none"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-border-subtle px-4 py-2.5 text-xs text-muted">
            <span>
              Page {data.pagination.page} of {Math.max(1, data.pagination.totalPages)} (
              {data.pagination.total} total)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!data.pagination.hasPrevPage}
                onClick={() => updateParams({ page: String(page - 1) })}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!data.pagination.hasNextPage}
                onClick={() => updateParams({ page: String(page + 1) })}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}

      <CreateRequirementDialog
        projectId={projectId}
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(id) => updateParams({ drawerId: id })}
      />

      <RequirementDrawer
        projectId={projectId}
        reqId={drawerId}
        canEdit={canEdit}
        onClose={() => updateParams({ drawerId: null })}
      />
    </div>
  );
}
