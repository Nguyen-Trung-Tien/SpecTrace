"use client";

import { useTranslateError } from "@/lib/i18n-helpers";
import { cn } from "@/lib/utils";
import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { type BugStatus, type ProjectRole, canTransitionBug } from "@spectrace/shared";
import { AlertTriangle, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { useTransitionBug } from "../hooks/use-bugs";
import type { BugSummary } from "../types";
import { BugSeverityBadge } from "./bug-badges";

const KANBAN_COLUMNS: BugStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "FIXED",
  "VERIFIED",
  "REOPENED",
  "WONT_FIX",
  "CLOSED",
];

interface BugsKanbanProps {
  projectId: string;
  bugs: BugSummary[];
  currentRole: ProjectRole;
  onSelectBug: (bugId: string) => void;
}

function KanbanCard({
  bug,
  unassignedLabel,
  onSelect,
  isOverlay = false,
}: {
  bug: BugSummary;
  unassignedLabel: string;
  onSelect?: () => void;
  isOverlay?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: bug.id,
    data: { bug },
  });

  const style =
    transform && !isOverlay
      ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
      : undefined;

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      {...(isOverlay ? {} : listeners)}
      {...(isOverlay ? {} : attributes)}
      onClick={onSelect}
      className={cn(
        "cursor-grab rounded-md border border-border-subtle bg-surface p-3 shadow-sm transition-colors hover:border-accent/60 active:cursor-grabbing",
        isDragging && !isOverlay && "opacity-40",
        isOverlay && "rotate-1 shadow-lg ring-2 ring-accent",
      )}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-accent">{bug.code}</span>
        <BugSeverityBadge severity={bug.severity} />
      </div>
      <p className="line-clamp-2 text-xs font-medium text-primary">{bug.title}</p>
      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-secondary">
        <span className="truncate">{bug.assignee ? bug.assignee.fullName : unassignedLabel}</span>
        {bug.testCaseCode && <span className="shrink-0 font-mono">{bug.testCaseCode}</span>}
      </div>
    </div>
  );
}

function KanbanColumn({
  status,
  label,
  count,
  children,
}: {
  status: BugStatus;
  label: string;
  count: number;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex min-w-0 flex-col rounded-lg border border-border-subtle bg-canvas p-2.5 transition-colors",
        isOver && "border-accent bg-accent-subtle/20",
      )}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
        <span className="truncate text-xs font-semibold uppercase tracking-wider text-secondary">
          {label}
        </span>
        <span className="shrink-0 rounded-full bg-elevated px-2 py-0.5 text-xs font-medium text-secondary">
          {count}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2">{children}</div>
    </div>
  );
}

export function BugsKanban({ projectId, bugs, currentRole, onSelectBug }: BugsKanbanProps) {
  const t = useTranslations("bugs");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const transitionBug = useTransitionBug(projectId);
  const [activeBug, setActiveBug] = useState<BugSummary | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const handleDragStart = (event: DragStartEvent) => {
    const bug = bugs.find((b) => b.id === String(event.active.id)) ?? null;
    setActiveBug(bug);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveBug(null);
    const { active, over } = event;
    if (!over) return;

    const bugId = String(active.id);
    const targetStatus = String(over.id) as BugStatus;
    const draggedBug = bugs.find((b) => b.id === bugId);
    if (!draggedBug || draggedBug.status === targetStatus) return;

    const { validState, validRole } = canTransitionBug(
      draggedBug.status,
      targetStatus,
      currentRole,
    );

    if (!validState || !validRole) {
      setBoardError(t("invalidTransition"));
      return;
    }

    setBoardError(null);
    try {
      await transitionBug.mutateAsync({
        bugId: draggedBug.id,
        body: {
          expectedVersion: draggedBug.version,
          toStatus: targetStatus,
        },
      });
    } catch (err) {
      setBoardError(translateError(err));
    }
  };

  return (
    <div className="space-y-3">
      {boardError && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{boardError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBoardError(null)}
            aria-label="Dismiss error"
            className="rounded p-0.5 hover:bg-danger/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
          {KANBAN_COLUMNS.map((status) => {
            const colBugs = bugs.filter((b) => b.status === status);
            return (
              <KanbanColumn
                key={status}
                status={status}
                label={tCommon(`enums.bugStatus.${status}`)}
                count={colBugs.length}
              >
                {colBugs.map((bug) => (
                  <KanbanCard
                    key={bug.id}
                    bug={bug}
                    unassignedLabel={tCommon("unassigned")}
                    onSelect={() => onSelectBug(bug.id)}
                  />
                ))}
                {colBugs.length === 0 && (
                  <div className="rounded border border-dashed border-border-subtle py-6 text-center text-[11px] text-secondary">
                    {tCommon("none")}
                  </div>
                )}
              </KanbanColumn>
            );
          })}
        </div>

        <DragOverlay>
          {activeBug ? (
            <KanbanCard bug={activeBug} unassignedLabel={tCommon("unassigned")} isOverlay />
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
