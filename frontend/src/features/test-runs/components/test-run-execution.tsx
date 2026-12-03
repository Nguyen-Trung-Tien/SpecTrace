"use client";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CreateBugFromResultDrawer } from "@/features/bugs/components/create-bug-dialog";
import { apiClient } from "@/lib/api-client";
import { useTranslateError } from "@/lib/i18n-helpers";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@spectrace/shared";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Bug,
  CheckCircle2,
  CircleSlash,
  Lock,
  MinusCircle,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCompleteTestRun, useRecordTestResult, useTestRunDetail } from "../hooks/use-test-runs";
import type {
  ExecutedTestResultStatus,
  StepResult,
  TestResultItem,
  TestResultStatus,
} from "../types";
import { TestRunProgressBar } from "./test-runs-list";

const RESULT_BADGES: Record<TestResultStatus, BadgeProps["variant"]> = {
  UNTESTED: "neutral",
  PASS: "success",
  FAIL: "danger",
  BLOCKED: "warning",
  SKIPPED: "neutral",
};

export function TestRunExecution({ projectId, runId }: { projectId: string; runId: string }) {
  const t = useTranslations("testRuns");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const { data: run, isLoading, isError, refetch } = useTestRunDetail(projectId, runId);
  const recordResult = useRecordTestResult(projectId, runId);
  const completeRun = useCompleteTestRun(projectId, runId);

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiClient.get<ProjectSummary[]>("/projects"),
  });
  const currentRole = projects?.find((p) => p.id === projectId)?.myRole ?? "VIEWER";
  const canExecute = currentRole === "ADMIN" || currentRole === "QA";

  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [stepResults, setStepResults] = useState<StepResult[]>([]);
  const [actualNotes, setActualNotes] = useState("");
  const [environment, setEnvironment] = useState("");
  const [bugDrawerResult, setBugDrawerResult] = useState<TestResultItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [createdBugNotice, setCreatedBugNotice] = useState<string | null>(null);
  const initializedResultIdRef = useRef<string | null>(null);

  const activeResult =
    run?.results.find((r) => r.id === selectedResultId) ?? run?.results[0] ?? null;

  useEffect(() => {
    if (!activeResult) return;
    if (selectedResultId !== activeResult.id) {
      setSelectedResultId(activeResult.id);
    }
    if (initializedResultIdRef.current === activeResult.id) return;
    initializedResultIdRef.current = activeResult.id;

    const existingMap = new Map(activeResult.stepResults.map((sr) => [sr.stepId, sr]));
    const steps =
      activeResult.stepsSnapshot.length > 0
        ? activeResult.stepsSnapshot
        : activeResult.testCaseSnapshot.steps;

    setStepResults(
      steps.map((step) => ({
        stepId: step.id,
        status: existingMap.get(step.id)?.status ?? "UNTESTED",
        actualResult: existingMap.get(step.id)?.actualResult ?? "",
      })),
    );
    setActualNotes(activeResult.actualNotes ?? "");
    setEnvironment(activeResult.environment ?? run?.environment ?? "");
    setActionError(null);
  }, [activeResult, run?.environment, selectedResultId]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded bg-elevated" />
        <div className="grid grid-cols-12 gap-4">
          <div className="col-span-4 h-96 animate-pulse rounded-lg bg-elevated" />
          <div className="col-span-8 h-96 animate-pulse rounded-lg bg-elevated" />
        </div>
      </div>
    );
  }

  if (isError || !run) {
    return (
      <div className="rounded-lg border border-danger/40 bg-danger-bg p-6 text-center">
        <p className="text-sm font-medium text-danger">{tCommon("somethingWentWrong")}</p>
        <Button size="sm" variant="outline" className="mt-3" onClick={() => void refetch()}>
          {tCommon("retry")}
        </Button>
      </div>
    );
  }

  const isClosed = run.status === "COMPLETED" || run.status === "ABORTED";

  const updateStepStatus = (stepId: string, status: TestResultStatus) => {
    setStepResults((prev) => prev.map((sr) => (sr.stepId === stepId ? { ...sr, status } : sr)));
  };

  const updateStepActual = (stepId: string, actualResult: string) => {
    setStepResults((prev) =>
      prev.map((sr) => (sr.stepId === stepId ? { ...sr, actualResult } : sr)),
    );
  };

  const handleGrade = async (status: ExecutedTestResultStatus) => {
    if (!activeResult || isClosed || !canExecute) return;
    setActionError(null);
    setCreatedBugNotice(null);

    try {
      await recordResult.mutateAsync({
        resultId: activeResult.id,
        body: {
          status,
          stepResults: stepResults.map((sr) => ({
            stepId: sr.stepId,
            status: sr.status === "UNTESTED" && status === "PASS" ? "PASS" : sr.status,
            actualResult: sr.actualResult?.trim() || null,
          })),
          actualNotes: actualNotes.trim() || null,
          environment: environment.trim() || null,
        },
      });
    } catch (err) {
      setActionError(translateError(err));
    }
  };

  const handleComplete = async (status: "COMPLETED" | "ABORTED") => {
    setActionError(null);
    try {
      await completeRun.mutateAsync({ status });
    } catch (err) {
      setActionError(translateError(err));
    }
  };

  const activeSteps = activeResult
    ? activeResult.stepsSnapshot.length > 0
      ? activeResult.stepsSnapshot
      : activeResult.testCaseSnapshot.steps
    : [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border-subtle bg-surface p-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              href={`/projects/${projectId}/test-runs`}
              className="inline-flex items-center gap-1 text-xs text-secondary hover:text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t("title")}
            </Link>
            <span className="font-mono text-xs font-semibold text-accent">{run.code}</span>
            <Badge variant={isClosed ? "neutral" : "info"}>
              {tCommon(`enums.testRunStatus.${run.status}`)}
            </Badge>
          </div>
          <h1 className="text-lg font-semibold text-primary">{run.name}</h1>
        </div>

        <div className="flex items-center gap-4">
          <div className="w-48">
            <TestRunProgressBar counts={run.counts} />
          </div>

          {canExecute && !isClosed && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={completeRun.isPending}
                onClick={() => void handleComplete("ABORTED")}
              >
                {t("abortRun")}
              </Button>
              <Button
                size="sm"
                disabled={completeRun.isPending}
                onClick={() => void handleComplete("COMPLETED")}
              >
                {t("completeRun")}
              </Button>
            </div>
          )}
        </div>
      </div>

      {isClosed && (
        <div className="flex items-center gap-2 rounded-md border border-border-subtle bg-elevated px-3 py-2 text-xs text-secondary">
          <Lock className="h-3.5 w-3.5" />
          {t("lockedBanner", { status: tCommon(`enums.testRunStatus.${run.status}`) })}
        </div>
      )}

      {actionError && (
        <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
          {actionError}
        </div>
      )}

      {createdBugNotice && (
        <div className="flex items-center justify-between rounded-md border border-success/40 bg-success-bg px-3 py-2 text-xs text-success">
          <span>{t("bugCreatedFromResult", { code: createdBugNotice })}</span>
          <Link href={`/projects/${projectId}/bugs`} className="font-semibold underline">
            {tCommon("next")} →
          </Link>
        </div>
      )}

      {/* Split Runner */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left List */}
        <div className="divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle bg-surface lg:col-span-4">
          {run.results.map((res) => {
            const isSelected = activeResult?.id === res.id;
            return (
              <button
                key={res.id}
                type="button"
                onClick={() => setSelectedResultId(res.id)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left transition-colors hover:bg-elevated/60",
                  isSelected && "bg-accent-subtle/30",
                )}
              >
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-accent">
                    {res.testCaseSnapshot.code}
                  </div>
                  <div className="truncate text-xs font-medium text-primary">
                    {res.testCaseSnapshot.title}
                  </div>
                </div>
                <Badge variant={RESULT_BADGES[res.status]}>
                  {tCommon(`enums.testResultStatus.${res.status}`)}
                </Badge>
              </button>
            );
          })}
        </div>

        {/* Right Execution Pane */}
        <div className="rounded-lg border border-border-subtle bg-surface p-5 lg:col-span-8">
          {activeResult ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-accent">
                      {activeResult.testCaseSnapshot.code}
                    </span>
                    <Badge variant={RESULT_BADGES[activeResult.status]}>
                      {tCommon(`enums.testResultStatus.${activeResult.status}`)}
                    </Badge>
                  </div>
                  <h2 className="mt-1 text-base font-semibold text-primary">
                    {activeResult.testCaseSnapshot.title}
                  </h2>
                  {activeResult.testCaseSnapshot.preconditions && (
                    <p className="mt-1 text-xs text-secondary">
                      {activeResult.testCaseSnapshot.preconditions}
                    </p>
                  )}
                </div>

                {activeResult.status === "FAIL" && canExecute && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setBugDrawerResult(activeResult)}
                  >
                    <Bug className="mr-1.5 h-4 w-4" />
                    {t("createBugFromFailure")}
                  </Button>
                )}
              </div>

              {/* Linked Bugs if any */}
              {activeResult.linkedBugs.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-border-subtle bg-canvas p-2.5 text-xs">
                  <span className="font-medium text-secondary">{t("linkedBugs")}:</span>
                  {activeResult.linkedBugs.map((b) => (
                    <Link
                      key={b.id}
                      href={`/projects/${projectId}/bugs?drawerId=${b.id}`}
                      className="inline-flex items-center gap-1 rounded bg-danger-bg px-2 py-0.5 font-mono text-danger hover:underline"
                    >
                      {b.code} ({b.status})
                    </Link>
                  ))}
                </div>
              )}

              {/* Steps */}
              <div className="space-y-2.5">
                {activeSteps.map((step) => {
                  const sr = stepResults.find((item) => item.stepId === step.id);
                  const stepStatus = sr?.status ?? "UNTESTED";

                  return (
                    <div
                      key={step.id}
                      className="rounded-md border border-border-subtle bg-canvas p-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-primary">
                            {t("stepNumber", { order: step.order })}: {step.action}
                          </div>
                          <div className="text-xs text-secondary">{step.expectedResult}</div>
                        </div>

                        {canExecute && !isClosed && (
                          <div className="flex items-center gap-1">
                            {(["PASS", "FAIL", "BLOCKED", "SKIPPED"] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => updateStepStatus(step.id, st)}
                                className={cn(
                                  "rounded px-2 py-1 text-[11px] font-medium transition-colors",
                                  stepStatus === st
                                    ? st === "PASS"
                                      ? "bg-success text-white"
                                      : st === "FAIL"
                                        ? "bg-danger text-white"
                                        : st === "BLOCKED"
                                          ? "bg-warning text-white"
                                          : "bg-secondary text-white"
                                    : "border border-border-subtle bg-surface text-secondary hover:text-primary",
                                )}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {canExecute && !isClosed && (
                        <Input
                          value={sr?.actualResult ?? ""}
                          onChange={(e) => updateStepActual(step.id, e.target.value)}
                          placeholder="Actual result / observation for this step (optional)"
                          className="mt-2 h-8 text-xs"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Notes & Environment */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="exec-notes"
                    className="mb-1 block text-xs font-medium text-secondary"
                  >
                    {t("actualNotesLabel")}
                  </label>
                  <Input
                    id="exec-notes"
                    value={actualNotes}
                    disabled={isClosed || !canExecute}
                    onChange={(e) => setActualNotes(e.target.value)}
                    placeholder={t("actualNotesPlaceholder")}
                  />
                </div>
                <div>
                  <label
                    htmlFor="exec-env"
                    className="mb-1 block text-xs font-medium text-secondary"
                  >
                    {t("environmentLabel")}
                  </label>
                  <Input
                    id="exec-env"
                    value={environment}
                    disabled={isClosed || !canExecute}
                    onChange={(e) => setEnvironment(e.target.value)}
                    placeholder={t("environmentPlaceholder")}
                  />
                </div>
              </div>

              {/* Overall Result Grading Buttons */}
              {canExecute && !isClosed && (
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={recordResult.isPending}
                    onClick={() => void handleGrade("SKIPPED")}
                  >
                    <MinusCircle className="mr-1.5 h-4 w-4" />
                    {tCommon("enums.testResultStatus.SKIPPED")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={recordResult.isPending}
                    onClick={() => void handleGrade("BLOCKED")}
                  >
                    <CircleSlash className="mr-1.5 h-4 w-4 text-warning" />
                    {tCommon("enums.testResultStatus.BLOCKED")}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={recordResult.isPending}
                    onClick={() => void handleGrade("FAIL")}
                  >
                    <XCircle className="mr-1.5 h-4 w-4" />
                    {tCommon("enums.testResultStatus.FAIL")}
                  </Button>
                  <Button
                    size="sm"
                    disabled={recordResult.isPending}
                    onClick={() => void handleGrade("PASS")}
                  >
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                    {tCommon("enums.testResultStatus.PASS")}
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-secondary">
              No test results in this run.
            </div>
          )}
        </div>
      </div>

      <CreateBugFromResultDrawer
        projectId={projectId}
        runId={runId}
        runCode={run.code}
        result={bugDrawerResult}
        onClose={() => setBugDrawerResult(null)}
        onCreated={(bugCode) => setCreatedBugNotice(bugCode)}
      />
    </div>
  );
}
