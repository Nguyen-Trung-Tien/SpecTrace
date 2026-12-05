"use client";

import { useFormattedDate } from "@/lib/i18n-helpers";
import { type ColumnDef, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import type { BugSummary } from "../types";
import { BugSeverityBadge, BugStatusBadge } from "./bug-badges";

interface BugsTableProps {
  bugs: BugSummary[];
  onSelectBug: (bugId: string) => void;
}

export function BugsTable({ bugs, onSelectBug }: BugsTableProps) {
  const t = useTranslations("bugs");
  const tCommon = useTranslations("common");
  const { dateOnly } = useFormattedDate();

  const columns = useMemo<ColumnDef<BugSummary>[]>(
    () => [
      {
        accessorKey: "code",
        header: t("codeColumn"),
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-mono text-xs font-semibold text-accent">
            {row.original.code}
          </span>
        ),
      },
      {
        accessorKey: "title",
        header: t("titleColumn"),
        cell: ({ row }) => (
          <div className="min-w-[180px] max-w-xs line-clamp-2 font-medium text-primary xl:max-w-sm">
            {row.original.title}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: t("statusColumn"),
        cell: ({ row }) => <BugStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "severity",
        header: t("severityColumn"),
        cell: ({ row }) => <BugSeverityBadge severity={row.original.severity} />,
      },
      {
        id: "source",
        header: t("linkedSource"),
        cell: ({ row }) => {
          const b = row.original;
          if (!b.testRunCode && !b.testCaseCode) {
            return <span className="text-xs text-secondary">—</span>;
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
        header: t("assigneeColumn"),
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-secondary">
            {row.original.assignee ? row.original.assignee.fullName : tCommon("unassigned")}
          </span>
        ),
      },
      {
        accessorKey: "updatedAt",
        header: t("updatedColumn"),
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-secondary">
            {dateOnly(row.original.updatedAt)}
          </span>
        ),
      },
    ],
    [t, tCommon, dateOnly],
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
                  className="whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-secondary"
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
