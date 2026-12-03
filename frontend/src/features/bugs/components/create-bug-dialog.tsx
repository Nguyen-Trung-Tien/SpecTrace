"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiClientError } from "@/lib/api-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { CreateBugFromResultSchema, CreateBugSchema } from "@spectrace/shared";
import { Bug, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import type { TestResultItem } from "../../test-runs/types";
import { useCreateBug, useCreateBugFromResult, useProjectMembers } from "../hooks/use-bugs";

interface CreateBugDialogProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (bugId: string) => void;
}

export function CreateBugDialog({
  projectId,
  open,
  onOpenChange,
  onCreated,
}: CreateBugDialogProps) {
  const createBug = useCreateBug(projectId);
  const { data: members } = useProjectMembers(projectId);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<z.input<typeof CreateBugSchema>>({
    resolver: zodResolver(CreateBugSchema),
    defaultValues: {
      title: "",
      description: "",
      stepsToReproduce: "",
      expectedResult: "",
      actualResult: "",
      environment: "",
      severity: "MAJOR",
      assigneeId: null,
    },
  });

  const handleSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const created = await createBug.mutateAsync({
        ...values,
        description: values.description ?? "",
        stepsToReproduce: values.stepsToReproduce ?? "",
        severity: values.severity ?? "MAJOR",
        assigneeId: values.assigneeId || null,
        expectedResult: values.expectedResult || null,
        actualResult: values.actualResult || null,
        environment: values.environment || null,
      });
      form.reset();
      onOpenChange(false);
      onCreated?.(created.id);
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : "Failed to create bug");
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Report New Bug</DialogTitle>
          <DialogDescription>Create a standalone defect tracked in this project.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          {serverError && (
            <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
              {serverError}
            </div>
          )}

          <div>
            <label htmlFor="bug-title" className="mb-1 block text-xs font-medium text-secondary">
              Title
            </label>
            <Input
              id="bug-title"
              placeholder="e.g., Checkout fails with HTTP 500 when applying promo code"
              {...form.register("title")}
            />
            {form.formState.errors.title && (
              <p className="mt-1 text-xs text-danger">{form.formState.errors.title.message}</p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="bug-severity"
                className="mb-1 block text-xs font-medium text-secondary"
              >
                Severity
              </label>
              <select
                id="bug-severity"
                {...form.register("severity")}
                className="h-9 w-full rounded-md border border-border-subtle bg-canvas px-2.5 text-sm text-primary"
              >
                <option value="BLOCKER">BLOCKER</option>
                <option value="CRITICAL">CRITICAL</option>
                <option value="MAJOR">MAJOR</option>
                <option value="MINOR">MINOR</option>
                <option value="TRIVIAL">TRIVIAL</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="bug-assignee"
                className="mb-1 block text-xs font-medium text-secondary"
              >
                Assignee
              </label>
              <select
                id="bug-assignee"
                value={form.watch("assigneeId") ?? ""}
                onChange={(e) => form.setValue("assigneeId", e.target.value || null)}
                className="h-9 w-full rounded-md border border-border-subtle bg-canvas px-2.5 text-sm text-primary"
              >
                <option value="">Unassigned</option>
                {members?.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.fullName} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="bug-env" className="mb-1 block text-xs font-medium text-secondary">
                Environment
              </label>
              <Input id="bug-env" placeholder="staging" {...form.register("environment")} />
            </div>
          </div>

          <div>
            <label htmlFor="bug-steps" className="mb-1 block text-xs font-medium text-secondary">
              Steps to Reproduce (Markdown)
            </label>
            <textarea
              id="bug-steps"
              rows={4}
              {...form.register("stepsToReproduce")}
              className="w-full rounded-md border border-border-subtle bg-canvas p-2.5 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-accent"
              placeholder="1. Open checkout&#10;2. Submit form"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="bug-expected"
                className="mb-1 block text-xs font-medium text-secondary"
              >
                Expected Result
              </label>
              <textarea
                id="bug-expected"
                rows={2}
                {...form.register("expectedResult")}
                className="w-full rounded-md border border-border-subtle bg-canvas p-2 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
            <div>
              <label htmlFor="bug-actual" className="mb-1 block text-xs font-medium text-secondary">
                Actual Result
              </label>
              <textarea
                id="bug-actual"
                rows={2}
                {...form.register("actualResult")}
                className="w-full rounded-md border border-border-subtle bg-canvas p-2 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createBug.isPending}>
              {createBug.isPending ? "Creating..." : "Create Bug"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface CreateBugFromResultDrawerProps {
  projectId: string;
  runId: string;
  runCode: string;
  result: TestResultItem | null;
  onClose: () => void;
  onCreated?: (bugCode: string) => void;
}

function buildPrefillFromResult(result: TestResultItem, runCode: string) {
  const steps =
    result.stepsSnapshot.length > 0 ? result.stepsSnapshot : result.testCaseSnapshot.steps;
  const stepResultMap = new Map(result.stepResults.map((sr) => [sr.stepId, sr]));
  const failedStep = steps.find((s) => stepResultMap.get(s.id)?.status === "FAIL");
  const failedStepResult = failedStep ? stepResultMap.get(failedStep.id) : undefined;

  const title = failedStep
    ? `[${result.testCaseSnapshot.code}] ${result.testCaseSnapshot.title} - Step ${failedStep.order} Failed`
    : `[${result.testCaseSnapshot.code}] ${result.testCaseSnapshot.title} Failed`;

  const lines: string[] = [];
  if (result.testCaseSnapshot.preconditions) {
    lines.push(`**Preconditions:** ${result.testCaseSnapshot.preconditions}\n`);
  }
  lines.push("**Steps from Test Run Snapshot:**");
  for (const s of steps) {
    const sr = stepResultMap.get(s.id);
    lines.push(`${s.order}. ${s.action}${sr ? ` [${sr.status}]` : ""}`);
  }
  if (result.actualNotes) {
    lines.push(`\n**Execution Notes (${runCode}):**\n${result.actualNotes}`);
  }

  return {
    title: title.slice(0, 255),
    description: `Reported from Test Run ${runCode} (${result.testCaseSnapshot.code}).`,
    stepsToReproduce: lines.join("\n"),
    expectedResult: failedStep?.expectedResult ?? "",
    actualResult: failedStepResult?.actualResult ?? result.actualNotes ?? "",
    environment: result.environment ?? "",
  };
}

export function CreateBugFromResultDrawer({
  projectId,
  runId,
  runCode,
  result,
  onClose,
  onCreated,
}: CreateBugFromResultDrawerProps) {
  const createFromResult = useCreateBugFromResult(projectId, runId);
  const { data: members } = useProjectMembers(projectId);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<z.input<typeof CreateBugFromResultSchema>>({
    resolver: zodResolver(CreateBugFromResultSchema),
    defaultValues: {
      title: "",
      description: "",
      stepsToReproduce: "",
      expectedResult: "",
      actualResult: "",
      environment: "",
      severity: "MAJOR",
      assigneeId: null,
    },
  });

  useEffect(() => {
    if (!result) return;
    const prefill = buildPrefillFromResult(result, runCode);
    form.reset({
      ...prefill,
      severity: "MAJOR",
      assigneeId: null,
    });
    setServerError(null);
  }, [result, runCode, form]);

  useEffect(() => {
    if (!result) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [result, onClose]);

  if (!result) return null;

  const handleSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const created = await createFromResult.mutateAsync({
        resultId: result.id,
        body: {
          ...values,
          severity: values.severity ?? "MAJOR",
          assigneeId: values.assigneeId || null,
          expectedResult: values.expectedResult || null,
          actualResult: values.actualResult || null,
          environment: values.environment || null,
        },
      });
      onCreated?.(created.code);
      onClose();
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : "Failed to create bug");
    }
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close drawer"
        onClick={onClose}
        className="fixed inset-0 bg-black/50"
      />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-border-subtle bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3">
          <div className="flex items-center gap-2">
            <Bug className="h-4 w-4 text-danger" />
            <h2 className="text-sm font-semibold text-primary">
              Report Bug from {result.testCaseSnapshot.code}
            </h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close drawer">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-3 overflow-y-auto p-5">
          {serverError && (
            <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
              {serverError}
            </div>
          )}

          <div>
            <label
              htmlFor="prefill-title"
              className="mb-1 block text-xs font-medium text-secondary"
            >
              Title
            </label>
            <Input id="prefill-title" {...form.register("title")} />
            {form.formState.errors.title && (
              <p className="mt-1 text-xs text-danger">{form.formState.errors.title.message}</p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="prefill-severity"
                className="mb-1 block text-xs font-medium text-secondary"
              >
                Severity
              </label>
              <select
                id="prefill-severity"
                {...form.register("severity")}
                className="h-9 w-full rounded-md border border-border-subtle bg-canvas px-2.5 text-sm text-primary"
              >
                <option value="BLOCKER">BLOCKER</option>
                <option value="CRITICAL">CRITICAL</option>
                <option value="MAJOR">MAJOR</option>
                <option value="MINOR">MINOR</option>
                <option value="TRIVIAL">TRIVIAL</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="prefill-assignee"
                className="mb-1 block text-xs font-medium text-secondary"
              >
                Assignee
              </label>
              <select
                id="prefill-assignee"
                value={form.watch("assigneeId") ?? ""}
                onChange={(e) => form.setValue("assigneeId", e.target.value || null)}
                className="h-9 w-full rounded-md border border-border-subtle bg-canvas px-2.5 text-sm text-primary"
              >
                <option value="">Unassigned</option>
                {members?.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.fullName} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="prefill-env"
                className="mb-1 block text-xs font-medium text-secondary"
              >
                Environment
              </label>
              <Input id="prefill-env" {...form.register("environment")} />
            </div>
          </div>

          <div>
            <label
              htmlFor="prefill-steps"
              className="mb-1 block text-xs font-medium text-secondary"
            >
              Steps to Reproduce (Inherited from Snapshot)
            </label>
            <textarea
              id="prefill-steps"
              rows={6}
              {...form.register("stepsToReproduce")}
              className="w-full rounded-md border border-border-subtle bg-canvas p-2.5 font-mono text-xs text-primary focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div>
            <label
              htmlFor="prefill-expected"
              className="mb-1 block text-xs font-medium text-secondary"
            >
              Expected Result
            </label>
            <textarea
              id="prefill-expected"
              rows={2}
              {...form.register("expectedResult")}
              className="w-full rounded-md border border-border-subtle bg-canvas p-2 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div>
            <label
              htmlFor="prefill-actual"
              className="mb-1 block text-xs font-medium text-secondary"
            >
              Actual Result
            </label>
            <textarea
              id="prefill-actual"
              rows={2}
              {...form.register("actualResult")}
              className="w-full rounded-md border border-border-subtle bg-canvas p-2 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={createFromResult.isPending}>
              {createFromResult.isPending ? "Creating Bug..." : "Submit Bug"}
            </Button>
          </div>
        </form>
      </aside>
    </div>
  );
}
