"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiClientError } from "@/lib/api-client";
import { useTranslateError } from "@/lib/i18n-helpers";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ErrorCode,
  type TestStep,
  type UpdateTestCaseRequest,
  UpdateTestCaseSchema,
} from "@spectrace/shared";
import { AlertTriangle, CheckCircle2, Link2, RefreshCw, Trash2, Unlink, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  useAcknowledgeReview,
  useDeleteTestCase,
  useTestCaseDetail,
  useUnlinkRequirement,
  useUpdateTestCase,
} from "../hooks/use-test-cases";
import { LinkRequirementModal } from "./link-requirement-modal";
import { StepsEditor } from "./steps-editor";

interface TestCaseDrawerProps {
  projectId: string;
  tcId: string | null;
  canEdit: boolean;
  canLink: boolean;
  onClose: () => void;
}

export function TestCaseDrawer({
  projectId,
  tcId,
  canEdit,
  canLink,
  onClose,
}: TestCaseDrawerProps) {
  const t = useTranslations("testCases");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const [isEditing, setIsEditing] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const { data: detail, isLoading, isError, error, refetch } = useTestCaseDetail(projectId, tcId);
  const updateMutation = useUpdateTestCase(projectId, tcId ?? "");
  const deleteMutation = useDeleteTestCase(projectId);
  const unlinkMutation = useUnlinkRequirement(projectId, tcId ?? "");
  const acknowledgeMutation = useAcknowledgeReview(projectId, tcId ?? "");

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UpdateTestCaseRequest>({
    resolver: zodResolver(UpdateTestCaseSchema),
  });

  const watchedSteps = watch("steps");

  useEffect(() => {
    if (detail) {
      reset({
        expectedVersion: detail.version,
        title: detail.title,
        preconditions: detail.preconditions ?? "",
        priority: detail.priority,
        status: detail.status === "NEEDS_REVIEW" ? "READY" : detail.status,
        steps: detail.steps,
      });
    }
  }, [detail, reset]);

  useEffect(() => {
    if (!tcId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tcId, onClose]);

  if (!tcId) return null;

  const handleSave = async (values: UpdateTestCaseRequest) => {
    setConflictMessage(null);
    setSaveError(null);
    try {
      await updateMutation.mutateAsync({
        ...values,
        preconditions:
          values.preconditions !== undefined ? values.preconditions?.trim() || null : undefined,
      });
      setIsEditing(false);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === ErrorCode.RESOURCE_CONFLICT) {
        setConflictMessage(translateError(err));
      } else {
        setSaveError(translateError(err));
      }
    }
  };

  const handleDelete = async () => {
    if (!detail) return;
    await deleteMutation.mutateAsync(detail.id);
    onClose();
  };

  const handleAcknowledge = async () => {
    setSaveError(null);
    try {
      await acknowledgeMutation.mutateAsync();
    } catch (err) {
      setSaveError(translateError(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-border-subtle bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            {detail && (
              <>
                <span className="font-mono text-xs font-semibold text-accent">{detail.code}</span>
                <Badge variant={detail.status === "NEEDS_REVIEW" ? "warning" : "neutral"}>
                  {tCommon(`enums.testCaseStatus.${detail.status}`)}
                </Badge>
                <Badge variant="neutral">v{detail.version}</Badge>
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {isLoading && (
            <div className="space-y-3">
              <div className="h-6 w-2/3 animate-pulse rounded bg-elevated" />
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

          {detail && (
            <div className="space-y-5">
              {detail.status === "NEEDS_REVIEW" && (
                <div className="flex items-center justify-between gap-3 rounded-md border border-warning/50 bg-warning-bg p-3 text-xs text-warning">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-semibold">
                        {tCommon("enums.testCaseStatus.NEEDS_REVIEW")}
                      </p>
                    </div>
                  </div>
                  {canEdit && (
                    <Button
                      size="sm"
                      onClick={handleAcknowledge}
                      disabled={acknowledgeMutation.isPending}
                    >
                      <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                      {acknowledgeMutation.isPending ? tCommon("saving") : t("markReviewed")}
                    </Button>
                  )}
                </div>
              )}

              {conflictMessage && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-warning/50 bg-warning-bg p-3 text-xs text-warning">
                  <span>{conflictMessage}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setConflictMessage(null);
                      void refetch();
                    }}
                  >
                    <RefreshCw className="mr-1 h-3.5 w-3.5" />
                    {tCommon("retry")}
                  </Button>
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
                      setConflictMessage(null);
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
                      htmlFor="edit-tc-title"
                    >
                      Title
                    </label>
                    <Input id="edit-tc-title" {...register("title")} />
                    {errors.title && (
                      <p className="mt-1 text-xs text-danger">{errors.title.message}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        className="mb-1 block text-xs font-medium text-secondary"
                        htmlFor="edit-tc-status"
                      >
                        Status
                      </label>
                      <select
                        id="edit-tc-status"
                        className="flex h-9 w-full rounded-md border border-border-subtle bg-canvas px-3 text-sm text-primary"
                        {...register("status")}
                      >
                        <option value="DRAFT">DRAFT</option>
                        <option value="READY">READY</option>
                        <option value="DEPRECATED">DEPRECATED</option>
                      </select>
                    </div>
                    <div>
                      <label
                        className="mb-1 block text-xs font-medium text-secondary"
                        htmlFor="edit-tc-priority"
                      >
                        Priority
                      </label>
                      <select
                        id="edit-tc-priority"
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
                      htmlFor="edit-tc-pre"
                    >
                      Preconditions
                    </label>
                    <textarea
                      id="edit-tc-pre"
                      rows={2}
                      className="w-full rounded-md border border-border-subtle bg-canvas p-2.5 text-sm text-primary"
                      {...register("preconditions")}
                    />
                  </div>

                  <StepsEditor
                    steps={(watchedSteps as TestStep[] | undefined) ?? detail.steps}
                    onChange={(nextSteps) => setValue("steps", nextSteps, { shouldValidate: true })}
                  />

                  <div className="flex justify-end">
                    <Button type="submit" disabled={isSubmitting || updateMutation.isPending}>
                      {updateMutation.isPending ? tCommon("saving") : tCommon("saveChanges")}
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  {detail.preconditions && (
                    <div className="space-y-1">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Preconditions
                      </h3>
                      <p className="rounded-md border border-border-subtle bg-canvas p-3 text-sm text-primary">
                        {detail.preconditions}
                      </p>
                    </div>
                  )}

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Steps ({detail.steps.length})
                    </h3>
                    <div className="divide-y divide-border-subtle rounded-md border border-border-subtle bg-canvas">
                      {detail.steps.map((step) => (
                        <div key={step.id} className="grid grid-cols-12 gap-3 p-3 text-xs">
                          <span className="col-span-1 font-mono font-semibold text-accent">
                            #{step.order}
                          </span>
                          <div className="col-span-6">
                            <p className="font-medium text-muted">Action</p>
                            <p className="mt-0.5 text-primary">{step.action}</p>
                          </div>
                          <div className="col-span-5">
                            <p className="font-medium text-muted">Expected Result</p>
                            <p className="mt-0.5 text-primary">{step.expectedResult}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* Linked Requirements */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {t("linksColumn")} ({detail.linkedRequirements.length})
                  </h3>
                  {canLink && (
                    <Button size="sm" variant="outline" onClick={() => setLinkModalOpen(true)}>
                      <Link2 className="mr-1.5 h-3.5 w-3.5" />
                      {t("linkRequirement")}
                    </Button>
                  )}
                </div>

                {detail.linkedRequirements.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border-subtle p-3 text-xs text-muted">
                    {tCommon("none")}
                  </p>
                ) : (
                  <div className="divide-y divide-border-subtle rounded-md border border-border-subtle bg-canvas">
                    {detail.linkedRequirements.map((req) => (
                      <div
                        key={req.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-accent">{req.code}</span>
                          <span className="ml-2 text-primary">{req.title}</span>
                          {req.hasVersionDrift && (
                            <Badge variant="warning" className="ml-2">
                              v{req.linkedReqVersion} → v{req.currentReqVersion}
                            </Badge>
                          )}
                        </div>
                        {canLink && (
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Unlink requirement"
                            onClick={() => unlinkMutation.mutate(req.id)}
                            disabled={unlinkMutation.isPending}
                          >
                            <Unlink className="h-3.5 w-3.5 text-muted hover:text-danger" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {detail && (
        <LinkRequirementModal
          projectId={projectId}
          tcId={detail.id}
          alreadyLinkedIds={detail.linkedRequirements.map((r) => r.id)}
          open={linkModalOpen}
          onOpenChange={setLinkModalOpen}
        />
      )}
    </div>
  );
}
