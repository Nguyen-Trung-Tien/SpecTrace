"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MarkdownPreview } from "@/components/ui/markdown-preview";
import { ApiClientError } from "@/lib/api-client";
import { useFormattedDate, useTranslateError } from "@/lib/i18n-helpers";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ErrorCode,
  type RequirementVersionCompare,
  type UpdateRequirementRequest,
  UpdateRequirementSchema,
} from "@spectrace/shared";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, History, RefreshCw, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { requirementsApi } from "../api/requirements.api";
import { requirementKeys } from "../hooks/query-keys";
import {
  useDeleteRequirement,
  useRequirementDetail,
  useRequirementVersions,
  useUpdateRequirement,
} from "../hooks/use-requirements";

interface RequirementDrawerProps {
  projectId: string;
  reqId: string | null;
  canEdit: boolean;
  onClose: () => void;
}

export function RequirementDrawer({ projectId, reqId, canEdit, onClose }: RequirementDrawerProps) {
  const t = useTranslations("requirements");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const { dateTime } = useFormattedDate();
  const [activeTab, setActiveTab] = useState<"detail" | "history">("detail");
  const [isEditing, setIsEditing] = useState(false);
  const [conflictInfo, setConflictInfo] = useState<{
    expectedVersion?: number;
    currentVersion?: number;
    message: string;
  } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [compareFrom, setCompareFrom] = useState<number>(1);
  const [compareTo, setCompareTo] = useState<number>(1);

  const {
    data: detail,
    isLoading,
    isError,
    error,
    refetch,
  } = useRequirementDetail(projectId, reqId);
  const { data: versions } = useRequirementVersions(
    projectId,
    activeTab === "history" ? reqId : null,
  );

  const updateMutation = useUpdateRequirement(projectId, reqId ?? "");
  const deleteMutation = useDeleteRequirement(projectId);

  const { data: compareResult } = useQuery<RequirementVersionCompare>({
    queryKey: requirementKeys.compare(projectId, reqId ?? "", compareFrom, compareTo),
    queryFn: () => requirementsApi.compareVersions(projectId, reqId ?? "", compareFrom, compareTo),
    enabled: Boolean(
      activeTab === "history" &&
        reqId &&
        versions &&
        versions.length >= 2 &&
        compareFrom !== compareTo,
    ),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UpdateRequirementRequest>({
    resolver: zodResolver(UpdateRequirementSchema),
  });

  useEffect(() => {
    if (detail) {
      reset({
        expectedVersion: detail.version,
        title: detail.title,
        description: detail.description,
        acceptanceCriteria: detail.acceptanceCriteria ?? "",
        priority: detail.priority,
        status: detail.status,
        changeSummary: "",
      });
      setCompareFrom(1);
      setCompareTo(detail.version);
    }
  }, [detail, reset]);

  useEffect(() => {
    if (!reqId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [reqId, onClose]);

  if (!reqId) return null;

  const handleSave = async (values: UpdateRequirementRequest) => {
    setConflictInfo(null);
    setSaveError(null);
    try {
      await updateMutation.mutateAsync({
        ...values,
        acceptanceCriteria:
          values.acceptanceCriteria !== undefined
            ? values.acceptanceCriteria?.trim() || null
            : undefined,
        changeSummary: values.changeSummary?.trim() || undefined,
      });
      setIsEditing(false);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === ErrorCode.REQ_VERSION_CONFLICT) {
        setConflictInfo({
          message: err.message,
          expectedVersion:
            typeof err.details?.expectedVersion === "number"
              ? err.details.expectedVersion
              : undefined,
          currentVersion:
            typeof err.details?.currentVersion === "number"
              ? err.details.currentVersion
              : undefined,
        });
      } else {
        setSaveError(translateError(err));
      }
    }
  };

  const handleReloadLatest = async () => {
    setConflictInfo(null);
    setSaveError(null);
    await refetch();
  };

  const handleDelete = async () => {
    if (!detail) return;
    await deleteMutation.mutateAsync(detail.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-border-subtle bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {detail && (
              <>
                <span className="font-mono text-xs font-semibold text-accent">{detail.code}</span>
                <Badge variant="accent">v{detail.version}</Badge>
                <Badge variant="neutral">
                  {tCommon(`enums.requirementStatus.${detail.status}`)}
                </Badge>
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {canEdit && detail && (
              <Button
                variant="ghost"
                size="icon"
                title={tCommon("delete")}
                onClick={handleDelete}
                disabled={deleteMutation.isPending}
              >
                <Trash2 className="h-4 w-4 text-danger" />
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={onClose} aria-label={tCommon("close")}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border-subtle px-5">
          <button
            type="button"
            onClick={() => setActiveTab("detail")}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              activeTab === "detail"
                ? "border-accent text-primary"
                : "border-transparent text-muted hover:text-primary"
            }`}
          >
            {t("drawerTitle")}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              activeTab === "history"
                ? "border-accent text-primary"
                : "border-transparent text-muted hover:text-primary"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            {t("historyTab")}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {isLoading && (
            <div className="space-y-3">
              <div className="h-6 w-2/3 animate-pulse rounded bg-elevated" />
              <div className="h-24 w-full animate-pulse rounded bg-elevated" />
              <div className="h-24 w-full animate-pulse rounded bg-elevated" />
            </div>
          )}

          {isError && (
            <div className="rounded-md border border-danger/40 bg-danger-bg p-4 text-sm text-danger">
              <p>{translateError(error)}</p>
              <Button size="sm" variant="outline" className="mt-2" onClick={() => refetch()}>
                {tCommon("retry")}
              </Button>
            </div>
          )}

          {detail && activeTab === "detail" && (
            <div className="space-y-5">
              {conflictInfo && (
                <div className="rounded-md border border-warning/50 bg-warning-bg p-3 text-xs text-warning">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <p className="font-semibold">{t("versionConflictBanner")}</p>
                        {conflictInfo.currentVersion && (
                          <p className="mt-1 font-mono">
                            v{conflictInfo.expectedVersion} / v{conflictInfo.currentVersion}
                          </p>
                        )}
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={handleReloadLatest}>
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                      {t("reloadLatest")}
                    </Button>
                  </div>
                </div>
              )}

              {saveError && (
                <div className="rounded-md border border-danger/40 bg-danger-bg p-3 text-xs text-danger">
                  {saveError}
                </div>
              )}

              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-semibold text-primary">{detail.title}</h2>
                {canEdit && (
                  <Button
                    size="sm"
                    variant={isEditing ? "ghost" : "outline"}
                    onClick={() => {
                      setIsEditing((prev) => !prev);
                      setConflictInfo(null);
                      setSaveError(null);
                    }}
                  >
                    {isEditing ? tCommon("cancel") : tCommon("edit")}
                  </Button>
                )}
              </div>

              {isEditing ? (
                <form onSubmit={handleSubmit(handleSave)} className="space-y-4">
                  <input type="hidden" {...register("expectedVersion", { valueAsNumber: true })} />

                  <div>
                    <label
                      className="mb-1 block text-xs font-medium text-secondary"
                      htmlFor="edit-title"
                    >
                      Title
                    </label>
                    <Input id="edit-title" {...register("title")} />
                    {errors.title && (
                      <p className="mt-1 text-xs text-danger">{errors.title.message}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        className="mb-1 block text-xs font-medium text-secondary"
                        htmlFor="edit-status"
                      >
                        Status
                      </label>
                      <select
                        id="edit-status"
                        className="flex h-9 w-full rounded-md border border-border-subtle bg-canvas px-3 text-sm text-primary"
                        {...register("status")}
                      >
                        <option value="DRAFT">DRAFT</option>
                        <option value="REVIEW">REVIEW</option>
                        <option value="APPROVED">APPROVED</option>
                        <option value="DEPRECATED">DEPRECATED</option>
                      </select>
                    </div>
                    <div>
                      <label
                        className="mb-1 block text-xs font-medium text-secondary"
                        htmlFor="edit-priority"
                      >
                        Priority
                      </label>
                      <select
                        id="edit-priority"
                        className="flex h-9 w-full rounded-md border border-border-subtle bg-canvas px-3 text-sm text-primary"
                        {...register("priority")}
                      >
                        <option value="CRITICAL">CRITICAL</option>
                        <option value="HIGH">HIGH</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="LOW">LOW</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      className="mb-1 block text-xs font-medium text-secondary"
                      htmlFor="edit-desc"
                    >
                      Description (Markdown — content edits bump version & flag linked test cases)
                    </label>
                    <textarea
                      id="edit-desc"
                      rows={5}
                      className="w-full rounded-md border border-border-subtle bg-canvas p-2.5 text-sm text-primary"
                      {...register("description")}
                    />
                  </div>

                  <div>
                    <label
                      className="mb-1 block text-xs font-medium text-secondary"
                      htmlFor="edit-ac"
                    >
                      Acceptance Criteria (Markdown)
                    </label>
                    <textarea
                      id="edit-ac"
                      rows={4}
                      className="w-full rounded-md border border-border-subtle bg-canvas p-2.5 text-sm text-primary"
                      {...register("acceptanceCriteria")}
                    />
                  </div>

                  <div>
                    <label
                      className="mb-1 block text-xs font-medium text-secondary"
                      htmlFor="edit-summary"
                    >
                      Change Summary (optional)
                    </label>
                    <Input
                      id="edit-summary"
                      placeholder="Brief note for version history..."
                      {...register("changeSummary")}
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button type="submit" disabled={isSubmitting || updateMutation.isPending}>
                      {updateMutation.isPending ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Description
                    </h3>
                    <div className="rounded-md border border-border-subtle bg-canvas p-3.5">
                      <MarkdownPreview content={detail.description} />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Acceptance Criteria
                    </h3>
                    <div className="rounded-md border border-border-subtle bg-canvas p-3.5">
                      <MarkdownPreview
                        content={detail.acceptanceCriteria}
                        emptyText="No acceptance criteria specified."
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Linked Test Cases */}
              <div className="space-y-2 pt-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Linked Test Cases ({detail.linkedTestCases.length})
                </h3>
                {detail.linkedTestCases.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border-subtle p-3 text-xs text-muted">
                    Uncovered requirement — no test cases linked yet.
                  </p>
                ) : (
                  <div className="divide-y divide-border-subtle rounded-md border border-border-subtle bg-canvas">
                    {detail.linkedTestCases.map((tc) => (
                      <div
                        key={tc.id}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-medium text-accent">{tc.code}</span>
                          <span className="ml-2 text-primary">{tc.title}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[11px] text-muted">
                            linked v{tc.linkedReqVersion}
                          </span>
                          <Badge variant={tc.status === "NEEDS_REVIEW" ? "warning" : "neutral"}>
                            {tc.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {detail && activeTab === "history" && (
            <div className="space-y-4">
              {versions && versions.length >= 2 && (
                <div className="rounded-md border border-border-subtle bg-canvas p-3 space-y-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-medium text-secondary">Compare:</span>
                    <select
                      value={compareFrom}
                      onChange={(e) => setCompareFrom(Number(e.target.value))}
                      className="rounded border border-border-subtle bg-surface px-2 py-1 text-xs"
                    >
                      {versions.map((v) => (
                        <option key={v.id} value={v.versionNumber}>
                          v{v.versionNumber}
                        </option>
                      ))}
                    </select>
                    <span className="text-muted">→</span>
                    <select
                      value={compareTo}
                      onChange={(e) => setCompareTo(Number(e.target.value))}
                      className="rounded border border-border-subtle bg-surface px-2 py-1 text-xs"
                    >
                      {versions.map((v) => (
                        <option key={v.id} value={v.versionNumber}>
                          v{v.versionNumber}
                        </option>
                      ))}
                    </select>
                  </div>

                  {compareResult && (
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded border border-border-subtle bg-surface p-2.5">
                        <p className="mb-1 font-mono font-semibold text-muted">
                          From v{compareResult.from.versionNumber}
                        </p>
                        <p className="font-medium text-primary">{compareResult.from.title}</p>
                        <div className="mt-2">
                          <MarkdownPreview content={compareResult.from.description} />
                        </div>
                      </div>
                      <div className="rounded border border-border-subtle bg-surface p-2.5">
                        <p className="mb-1 font-mono font-semibold text-accent">
                          To v{compareResult.to.versionNumber}
                        </p>
                        <p className="font-medium text-primary">{compareResult.to.title}</p>
                        <div className="mt-2">
                          <MarkdownPreview content={compareResult.to.description} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                {versions?.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-md border border-border-subtle bg-canvas p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant="accent">v{v.versionNumber}</Badge>
                        <span className="font-medium text-primary">{v.title}</span>
                      </div>
                      <span className="text-muted">{dateTime(v.createdAt)}</span>
                    </div>
                    {v.changeSummary && (
                      <p className="mt-1.5 text-secondary">Note: {v.changeSummary}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
