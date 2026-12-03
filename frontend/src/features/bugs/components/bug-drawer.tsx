"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MarkdownPreview } from "@/components/ui/markdown-preview";
import { ApiClientError } from "@/lib/api-client";
import { useTranslateError } from "@/lib/i18n-helpers";
import {
  type BugSeverity,
  type BugStatus,
  ErrorCode,
  type ProjectRole,
  getAllowedBugTransitionsForRole,
} from "@spectrace/shared";
import { ArrowUpRight, RefreshCw, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useBugDetail, useProjectMembers, useTransitionBug, useUpdateBug } from "../hooks/use-bugs";
import { BugSeverityBadge, BugStatusBadge } from "./bug-badges";

interface BugDrawerProps {
  projectId: string;
  bugId: string | null;
  currentRole: ProjectRole;
  onClose: () => void;
}

export function BugDrawer({ projectId, bugId, currentRole, onClose }: BugDrawerProps) {
  const t = useTranslations("bugs");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const { data: bug, isLoading, isError, refetch } = useBugDetail(projectId, bugId);
  const { data: members } = useProjectMembers(projectId);
  const updateBug = useUpdateBug(projectId);
  const transitionBug = useTransitionBug(projectId);

  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState<BugSeverity>("MAJOR");
  const [assigneeId, setAssigneeId] = useState<string>("");
  const [stepsToReproduce, setStepsToReproduce] = useState("");
  const [expectedResult, setExpectedResult] = useState("");
  const [actualResult, setActualResult] = useState("");
  const [environment, setEnvironment] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);

  useEffect(() => {
    if (!bug) return;
    setTitle(bug.title);
    setSeverity(bug.severity);
    setAssigneeId(bug.assignee?.id ?? "");
    setStepsToReproduce(bug.stepsToReproduce);
    setExpectedResult(bug.expectedResult ?? "");
    setActualResult(bug.actualResult ?? "");
    setEnvironment(bug.environment ?? "");
    setIsEditing(false);
    setActionError(null);
    setHasConflict(false);
  }, [bug]);

  useEffect(() => {
    if (!bugId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [bugId, onClose]);

  if (!bugId) return null;

  const canEditFields = currentRole === "ADMIN" || currentRole === "QA" || currentRole === "DEV";
  const allowedTransitions = bug ? getAllowedBugTransitionsForRole(bug.status, currentRole) : [];

  const handleSave = async () => {
    if (!bug) return;
    setActionError(null);
    setHasConflict(false);
    try {
      await updateBug.mutateAsync({
        bugId: bug.id,
        body: {
          expectedVersion: bug.version,
          title,
          severity,
          assigneeId: assigneeId || null,
          stepsToReproduce,
          expectedResult: expectedResult || null,
          actualResult: actualResult || null,
          environment: environment || null,
        },
      });
      setIsEditing(false);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === ErrorCode.RESOURCE_CONFLICT) {
        setHasConflict(true);
      }
      setActionError(translateError(err));
    }
  };

  const handleTransition = async (toStatus: BugStatus) => {
    if (!bug) return;
    setActionError(null);
    setHasConflict(false);
    try {
      await transitionBug.mutateAsync({
        bugId: bug.id,
        body: {
          expectedVersion: bug.version,
          toStatus,
        },
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === ErrorCode.RESOURCE_CONFLICT) {
        setHasConflict(true);
      }
      setActionError(translateError(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label={tCommon("close")}
        onClick={onClose}
        className="fixed inset-0 bg-black/50"
      />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border-subtle bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3">
          <div className="flex items-center gap-2">
            {bug && <span className="font-mono text-xs font-semibold text-accent">{bug.code}</span>}
            {bug && <BugStatusBadge status={bug.status} />}
            {bug && <BugSeverityBadge severity={bug.severity} />}
            {bug && <span className="text-xs text-secondary">v{bug.version}</span>}
          </div>
          <div className="flex items-center gap-2">
            {bug && canEditFields && !isEditing && (
              <Button size="sm" variant="outline" onClick={() => setIsEditing(true)}>
                {tCommon("edit")}
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={onClose} aria-label={tCommon("close")}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {isLoading && (
            <div className="space-y-3">
              <div className="h-6 w-2/3 animate-pulse rounded bg-elevated" />
              <div className="h-24 w-full animate-pulse rounded bg-elevated" />
              <div className="h-32 w-full animate-pulse rounded bg-elevated" />
            </div>
          )}

          {isError && (
            <div className="rounded-md border border-danger/40 bg-danger-bg p-4 text-sm text-danger">
              {tCommon("somethingWentWrong")}
            </div>
          )}

          {actionError && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
              <span>{actionError}</span>
              {hasConflict && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void refetch()}
                  className="shrink-0"
                >
                  <RefreshCw className="mr-1 h-3 w-3" />
                  {tCommon("retry")}
                </Button>
              )}
            </div>
          )}

          {bug && (
            <>
              {/* Traceability Links */}
              {(bug.testRunId || bug.testCaseId || bug.requirementId) && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-border-subtle bg-canvas p-3 text-xs">
                  <span className="font-medium text-secondary">Traceability:</span>
                  {bug.testRunId && bug.testRunCode && (
                    <Link
                      href={`/projects/${projectId}/test-runs/${bug.testRunId}`}
                      className="inline-flex items-center gap-1 rounded bg-elevated px-2 py-1 font-mono text-accent hover:underline"
                    >
                      {bug.testRunCode}
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  )}
                  {bug.testCaseId && bug.testCaseCode && (
                    <Link
                      href={`/projects/${projectId}/test-cases?drawerId=${bug.testCaseId}`}
                      className="inline-flex items-center gap-1 rounded bg-elevated px-2 py-1 font-mono text-accent hover:underline"
                    >
                      {bug.testCaseCode}
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  )}
                  {bug.requirementId && bug.requirementCode && (
                    <Link
                      href={`/projects/${projectId}/requirements?drawerId=${bug.requirementId}`}
                      className="inline-flex items-center gap-1 rounded bg-elevated px-2 py-1 font-mono text-accent hover:underline"
                    >
                      {bug.requirementCode}
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              )}

              {/* Transition Actions */}
              {allowedTransitions.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-border-subtle bg-canvas p-3">
                  <span className="text-xs font-medium text-secondary">{t("transitionTo")}:</span>
                  {allowedTransitions.map((nextStatus) => (
                    <Button
                      key={nextStatus}
                      size="sm"
                      variant="outline"
                      disabled={transitionBug.isPending}
                      onClick={() => void handleTransition(nextStatus)}
                    >
                      {tCommon(`enums.bugStatus.${nextStatus}`)}
                    </Button>
                  ))}
                </div>
              )}

              {isEditing ? (
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="edit-bug-title"
                      className="mb-1 block text-xs font-medium text-secondary"
                    >
                      {t("titleLabel")}
                    </label>
                    <Input
                      id="edit-bug-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="edit-bug-sev"
                        className="mb-1 block text-xs font-medium text-secondary"
                      >
                        {t("severityLabel")}
                      </label>
                      <select
                        id="edit-bug-sev"
                        value={severity}
                        onChange={(e) => setSeverity(e.target.value as BugSeverity)}
                        className="h-9 w-full rounded-md border border-border-subtle bg-canvas px-2.5 text-sm text-primary"
                      >
                        <option value="BLOCKER">{tCommon("enums.bugSeverity.BLOCKER")}</option>
                        <option value="CRITICAL">{tCommon("enums.bugSeverity.CRITICAL")}</option>
                        <option value="MAJOR">{tCommon("enums.bugSeverity.MAJOR")}</option>
                        <option value="MINOR">{tCommon("enums.bugSeverity.MINOR")}</option>
                        <option value="TRIVIAL">{tCommon("enums.bugSeverity.TRIVIAL")}</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="edit-bug-assignee"
                        className="mb-1 block text-xs font-medium text-secondary"
                      >
                        {t("assigneeLabel")}
                      </label>
                      <select
                        id="edit-bug-assignee"
                        value={assigneeId}
                        onChange={(e) => setAssigneeId(e.target.value)}
                        className="h-9 w-full rounded-md border border-border-subtle bg-canvas px-2.5 text-sm text-primary"
                      >
                        <option value="">{tCommon("unassigned")}</option>
                        {members?.map((m) => (
                          <option key={m.userId} value={m.userId}>
                            {m.fullName} ({m.role})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="edit-bug-env"
                        className="mb-1 block text-xs font-medium text-secondary"
                      >
                        Environment
                      </label>
                      <Input
                        id="edit-bug-env"
                        value={environment}
                        onChange={(e) => setEnvironment(e.target.value)}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-bug-steps"
                      className="mb-1 block text-xs font-medium text-secondary"
                    >
                      Steps to Reproduce (Markdown)
                    </label>
                    <textarea
                      id="edit-bug-steps"
                      rows={6}
                      value={stepsToReproduce}
                      onChange={(e) => setStepsToReproduce(e.target.value)}
                      className="w-full rounded-md border border-border-subtle bg-canvas p-2.5 font-mono text-xs text-primary"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="edit-bug-expected"
                        className="mb-1 block text-xs font-medium text-secondary"
                      >
                        Expected Result
                      </label>
                      <textarea
                        id="edit-bug-expected"
                        rows={3}
                        value={expectedResult}
                        onChange={(e) => setExpectedResult(e.target.value)}
                        className="w-full rounded-md border border-border-subtle bg-canvas p-2 text-sm text-primary"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="edit-bug-actual"
                        className="mb-1 block text-xs font-medium text-secondary"
                      >
                        Actual Result
                      </label>
                      <textarea
                        id="edit-bug-actual"
                        rows={3}
                        value={actualResult}
                        onChange={(e) => setActualResult(e.target.value)}
                        className="w-full rounded-md border border-border-subtle bg-canvas p-2 text-sm text-primary"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      variant="ghost"
                      onClick={() => setIsEditing(false)}
                      disabled={updateBug.isPending}
                    >
                      {tCommon("cancel")}
                    </Button>
                    <Button onClick={() => void handleSave()} disabled={updateBug.isPending}>
                      {updateBug.isPending ? tCommon("saving") : tCommon("saveChanges")}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold text-primary">{bug.title}</h3>

                  <div className="grid grid-cols-3 gap-3 rounded-md border border-border-subtle bg-canvas p-3 text-xs">
                    <div>
                      <span className="text-secondary">Reporter</span>
                      <p className="mt-0.5 font-medium text-primary">{bug.reporter.fullName}</p>
                    </div>
                    <div>
                      <span className="text-secondary">{t("assigneeLabel")}</span>
                      <p className="mt-0.5 font-medium text-primary">
                        {bug.assignee ? bug.assignee.fullName : tCommon("unassigned")}
                      </p>
                    </div>
                    <div>
                      <span className="text-secondary">Environment</span>
                      <p className="mt-0.5 font-medium text-primary">{bug.environment ?? "—"}</p>
                    </div>
                  </div>

                  {bug.description && (
                    <div>
                      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-secondary">
                        Description
                      </h4>
                      <div className="rounded-md border border-border-subtle bg-canvas p-3 text-sm">
                        <MarkdownPreview content={bug.description} />
                      </div>
                    </div>
                  )}

                  <div>
                    <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-secondary">
                      Steps to Reproduce
                    </h4>
                    <div className="rounded-md border border-border-subtle bg-canvas p-3 text-sm">
                      <MarkdownPreview
                        content={bug.stepsToReproduce || "_No reproduction steps provided._"}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-md border border-border-subtle bg-canvas p-3">
                      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-secondary">
                        Expected Result
                      </h4>
                      <p className="whitespace-pre-wrap text-xs text-primary">
                        {bug.expectedResult ?? "—"}
                      </p>
                    </div>
                    <div className="rounded-md border border-border-subtle bg-canvas p-3">
                      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-secondary">
                        Actual Result
                      </h4>
                      <p className="whitespace-pre-wrap text-xs text-primary">
                        {bug.actualResult ?? "—"}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
