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
import { type CreateRequirementRequest, CreateRequirementSchema } from "@spectrace/shared";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { useCreateRequirement } from "../hooks/use-requirements";

interface CreateRequirementDialogProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (reqId: string) => void;
}

export function CreateRequirementDialog({
  projectId,
  open,
  onOpenChange,
  onCreated,
}: CreateRequirementDialogProps) {
  const createMutation = useCreateRequirement(projectId);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof CreateRequirementSchema>, unknown, CreateRequirementRequest>({
    resolver: zodResolver(CreateRequirementSchema),
    defaultValues: {
      title: "",
      description: "",
      acceptanceCriteria: "",
      priority: "MEDIUM",
      status: "DRAFT",
    },
  });

  const onSubmit = async (values: CreateRequirementRequest) => {
    setServerError(null);
    try {
      const created = await createMutation.mutateAsync({
        ...values,
        acceptanceCriteria: values.acceptanceCriteria?.trim() || null,
      });
      reset();
      onOpenChange(false);
      onCreated?.(created.id);
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : "Failed to create requirement");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>New Requirement</DialogTitle>
          <DialogDescription>
            Creates a new requirement with an atomic code and immutable v1 snapshot.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-2 space-y-4">
          {serverError && (
            <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
              {serverError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-secondary" htmlFor="req-title">
              Title
            </label>
            <Input
              id="req-title"
              placeholder="e.g. User authentication via JWT & Refresh Token"
              {...register("title")}
            />
            {errors.title && <p className="mt-1 text-xs text-danger">{errors.title.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                className="mb-1 block text-xs font-medium text-secondary"
                htmlFor="req-priority"
              >
                Priority
              </label>
              <select
                id="req-priority"
                className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-accent"
                {...register("priority")}
              >
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-secondary" htmlFor="req-status">
                Initial Status
              </label>
              <select
                id="req-status"
                className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-accent"
                {...register("status")}
              >
                <option value="DRAFT">DRAFT</option>
                <option value="REVIEW">REVIEW</option>
              </select>
            </div>
          </div>

          <div>
            <label
              className="mb-1 block text-xs font-medium text-secondary"
              htmlFor="req-description"
            >
              Description (Markdown)
            </label>
            <textarea
              id="req-description"
              rows={4}
              placeholder="Describe the requirement in Markdown..."
              className="w-full rounded-md border border-border-subtle bg-surface p-2.5 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
              {...register("description")}
            />
            {errors.description && (
              <p className="mt-1 text-xs text-danger">{errors.description.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-secondary" htmlFor="req-ac">
              Acceptance Criteria (Markdown, optional)
            </label>
            <textarea
              id="req-ac"
              rows={3}
              placeholder="- Given ... When ... Then ..."
              className="w-full rounded-md border border-border-subtle bg-surface p-2.5 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
              {...register("acceptanceCriteria")}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || createMutation.isPending}>
              {createMutation.isPending ? "Creating..." : "Create Requirement"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
