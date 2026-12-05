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
import { useTranslateError, useTranslateZodIssue } from "@/lib/i18n-helpers";
import {
  CreateUserSchema,
  type ProjectRole,
  ProjectRoleSchema,
  type ProjectSummary,
} from "@spectrace/shared";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { useCreateUser } from "../hooks/use-users";

interface CreateUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adminProjects: ProjectSummary[];
  onCreated: () => void;
}

export function CreateUserDialog({
  open,
  onOpenChange,
  adminProjects,
  onCreated,
}: CreateUserDialogProps) {
  const t = useTranslations("users");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const translateZodIssue = useTranslateZodIssue();

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [projectId, setProjectId] = useState("");
  const [role, setRole] = useState<ProjectRole>("QA");
  const [formError, setFormError] = useState<string | null>(null);

  const createMutation = useCreateUser();

  const resetForm = () => {
    setEmail("");
    setFullName("");
    setPassword("");
    setProjectId("");
    setRole("QA");
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = CreateUserSchema.safeParse({
      email,
      fullName,
      password,
      projectId: projectId || undefined,
      role: projectId ? role : undefined,
    });

    if (!parsed.success) {
      setFormError(translateZodIssue(parsed.error.issues[0]));
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      resetForm();
      onOpenChange(false);
      onCreated();
    } catch (err) {
      setFormError(translateError(err));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetForm();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("createTitle")}</DialogTitle>
          <DialogDescription>{t("createDescription")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
              {formError}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="createUserEmail" className="text-xs font-medium text-secondary">
              {t("emailLabel")}
            </label>
            <Input
              id="createUserEmail"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("emailPlaceholder")}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="createUserFullName" className="text-xs font-medium text-secondary">
              {t("fullNameLabel")}
            </label>
            <Input
              id="createUserFullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={t("fullNamePlaceholder")}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="createUserPassword" className="text-xs font-medium text-secondary">
              {t("passwordLabel")}
            </label>
            <Input
              id="createUserPassword"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("passwordPlaceholder")}
              minLength={8}
              required
            />
          </div>

          {adminProjects.length > 0 && (
            <div className="space-y-3 rounded-md border border-border-subtle bg-elevated p-3">
              <div className="space-y-1.5">
                <label htmlFor="createUserProject" className="text-xs font-medium text-secondary">
                  {t("assignProjectLabel")}
                </label>
                <select
                  id="createUserProject"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="h-9 w-full rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-primary"
                >
                  <option value="">{t("noProjectSelected")}</option>
                  {adminProjects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.key} — {project.name}
                    </option>
                  ))}
                </select>
              </div>

              {projectId && (
                <div className="space-y-1.5">
                  <label htmlFor="createUserRole" className="text-xs font-medium text-secondary">
                    {t("roleLabel")}
                  </label>
                  <select
                    id="createUserRole"
                    value={role}
                    onChange={(e) => setRole(e.target.value as ProjectRole)}
                    className="h-9 w-full rounded-md border border-border-subtle bg-surface px-2.5 text-xs font-medium text-primary"
                  >
                    {ProjectRoleSchema.options.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? tCommon("creating") : t("newUser")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
