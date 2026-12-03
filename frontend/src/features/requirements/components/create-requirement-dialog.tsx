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
import { useTranslateError } from "@/lib/i18n-helpers";
import { zodResolver } from "@hookform/resolvers/zod";
import { type CreateRequirementRequest, CreateRequirementSchema } from "@spectrace/shared";
import { useTranslations } from "next-intl";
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
  const t = useTranslations("requirements");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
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
      setServerError(translateError(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("createTitle")}</DialogTitle>
          <DialogDescription>{t("createDescription")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-2 space-y-4">
          {serverError && (
            <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
              {serverError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-secondary" htmlFor="req-title">
              {t("titleLabel")}
            </label>
            <Input id="req-title" placeholder={t("titlePlaceholder")} {...register("title")} />
            {errors.title && <p className="mt-1 text-xs text-danger">{errors.title.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                className="mb-1 block text-xs font-medium text-secondary"
                htmlFor="req-priority"
              >
                {t("priorityLabel")}
              </label>
              <select
                id="req-priority"
                className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-accent"
                {...register("priority")}
              >
                <option value="CRITICAL">{tCommon("enums.priority.CRITICAL")}</option>
                <option value="HIGH">{tCommon("enums.priority.HIGH")}</option>
                <option value="MEDIUM">{tCommon("enums.priority.MEDIUM")}</option>
                <option value="LOW">{tCommon("enums.priority.LOW")}</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-secondary" htmlFor="req-status">
                {t("statusLabel")}
              </label>
              <select
                id="req-status"
                className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-accent"
                {...register("status")}
              >
                <option value="DRAFT">{tCommon("enums.requirementStatus.DRAFT")}</option>
                <option value="REVIEW">{tCommon("enums.requirementStatus.REVIEW")}</option>
              </select>
            </div>
          </div>

          <div>
            <label
              className="mb-1 block text-xs font-medium text-secondary"
              htmlFor="req-description"
            >
              {t("contentLabel")}
            </label>
            <textarea
              id="req-description"
              rows={4}
              placeholder={t("contentPlaceholder")}
              className="w-full rounded-md border border-border-subtle bg-surface p-2.5 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
              {...register("description")}
            />
            {errors.description && (
              <p className="mt-1 text-xs text-danger">{errors.description.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-secondary" htmlFor="req-ac">
              Acceptance Criteria (Markdown, {tCommon("optional")})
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
              {tCommon("cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting || createMutation.isPending}>
              {createMutation.isPending ? tCommon("creating") : t("createTitle")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
