"use client";

import { type ColumnDef, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { useMemo } from "react";
import type { BugSummary } from "../types";
import { BugSeverityBadge, BugStatusBadge } from "./bug-badges";

interface BugsTableProps {
  bugs: BugSummary[];
  onSelectBug: (bugId: string) => void;
}

export function BugsTable({ bugs, onSelectBug }: BugsTableProps) {
  const columns = useMemo<ColumnDef<BugSummary>[]>(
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
        cell: ({ row }) => (
          <div className="max-w-md truncate font-medium text-primary">{row.original.title}</div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <BugStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "severity",
        header: "Severity",
        cell: ({ row }) => <BugSeverityBadge severity={row.original.severity} />,
      },
      {
        id: "source",
        header: "Source",
        cell: ({ row }) => {
          const b = row.original;
          if (!b.testRunCode && !b.testCaseCode) {
            return <span className="text-xs text-secondary">Standalone</span>;
          }
          return (
            <div className="flex flex-wrap gap-1 font-mono text-xs text-secondary">
              {b.testRunCode && (
                <span className="rounded bg-elevated px-1.5 py-0.5">{b.testRunCode}</span>
              )}
              {b.testCaseCode && (
                <span className="rounded bg-elevated px-1.5 py-0.5">{b.testCaseCode}</span>
              )}
            </div>
          );
        },
      },
      {
        id: "assignee",
        header: "Assignee",
        cell: ({ row }) => (
          <span className="text-xs text-secondary">
            {row.original.assignee ? row.original.assignee.fullName : "Unassigned"}
          </span>
        ),
      },
      {
        accessorKey: "updatedAt",
        header: "Updated",
        cell: ({ row }) => (
          <span className="text-xs text-secondary">
            {new Date(row.original.updatedAt).toLocaleDateString()}
          </span>
        ),
      },
    ],
    [],
  );

  const table = useReactTable({
    data: bugs,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="border-b border-border-subtle bg-elevated/60">
              {hg.headers.map((header) => (
                <th
                  key={header.id}
                  className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-secondary"
                >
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
              onClick={() => onSelectBug(row.original.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectBug(row.original.id);
                }
              }}
              className="cursor-pointer transition-colors hover:bg-elevated/50"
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
  );
}
