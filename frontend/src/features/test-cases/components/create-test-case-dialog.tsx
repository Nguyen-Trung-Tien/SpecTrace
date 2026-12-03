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
import { type CreateTestCaseRequest, CreateTestCaseSchema, type TestStep } from "@spectrace/shared";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { useCreateTestCase } from "../hooks/use-test-cases";
import { StepsEditor } from "./steps-editor";

interface CreateTestCaseDialogProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (tcId: string) => void;
}

function makeDefaultStep(): TestStep {
  return {
    id: crypto.randomUUID(),
    order: 1,
    action: "",
    expectedResult: "",
  };
}

export function CreateTestCaseDialog({
  projectId,
  open,
  onOpenChange,
  onCreated,
}: CreateTestCaseDialogProps) {
  const createMutation = useCreateTestCase(projectId);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof CreateTestCaseSchema>, unknown, CreateTestCaseRequest>({
    resolver: zodResolver(CreateTestCaseSchema),
    defaultValues: {
      title: "",
      preconditions: "",
      priority: "MEDIUM",
      status: "DRAFT",
      steps: [makeDefaultStep()],
    },
  });

  const steps = watch("steps");

  const onSubmit = async (values: CreateTestCaseRequest) => {
    setServerError(null);
    try {
      const created = await createMutation.mutateAsync({
        ...values,
        preconditions: values.preconditions?.trim() || null,
      });
      reset({
        title: "",
        preconditions: "",
        priority: "MEDIUM",
        status: "DRAFT",
        steps: [makeDefaultStep()],
      });
      onOpenChange(false);
      onCreated?.(created.id);
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : "Failed to create test case");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Test Case</DialogTitle>
          <DialogDescription>
            Define test steps in order. Drag rows to reorder before saving.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-2 space-y-4">
          {serverError && (
            <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
              {serverError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-secondary" htmlFor="tc-title">
              Title
            </label>
            <Input
              id="tc-title"
              placeholder="e.g. Verify login succeeds with valid email and password"
              {...register("title")}
            />
            {errors.title && <p className="mt-1 text-xs text-danger">{errors.title.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                className="mb-1 block text-xs font-medium text-secondary"
                htmlFor="tc-priority"
              >
                Priority
              </label>
              <select
                id="tc-priority"
                className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-primary"
                {...register("priority")}
              >
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-secondary" htmlFor="tc-status">
                Initial Status
              </label>
              <select
                id="tc-status"
                className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-primary"
                {...register("status")}
              >
                <option value="DRAFT">DRAFT</option>
                <option value="READY">READY</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-secondary" htmlFor="tc-pre">
              Preconditions (optional)
            </label>
            <textarea
              id="tc-pre"
              rows={2}
              placeholder="e.g. User account is active and verified"
              className="w-full rounded-md border border-border-subtle bg-surface p-2.5 text-sm text-primary"
              {...register("preconditions")}
            />
          </div>

          <StepsEditor
            steps={steps}
            onChange={(nextSteps) => setValue("steps", nextSteps, { shouldValidate: true })}
          />
          {errors.steps && (
            <p className="text-xs text-danger">
              {errors.steps.message ?? "Each step requires an action and expected result."}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || createMutation.isPending}>
              {createMutation.isPending ? "Creating..." : "Create Test Case"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
