"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { testCasesApi } from "@/features/test-cases/api/test-cases.api";
import { testCaseKeys } from "@/features/test-cases/hooks/query-keys";
import { useTranslateError } from "@/lib/i18n-helpers";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCreateTestRun } from "../hooks/use-test-runs";

interface CreateTestRunDialogProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateTestRunDialog({ projectId, open, onOpenChange }: CreateTestRunDialogProps) {
  const t = useTranslations("testRuns");
  const tCommon = useTranslations("common");
  const tVal = useTranslations("validation");
  const translateError = useTranslateError();
  const router = useRouter();
  const createRun = useCreateTestRun(projectId);

  const [name, setName] = useState("");
  const [environment, setEnvironment] = useState("staging");
  const [description, setDescription] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const { data: testCasesData, isLoading: loadingCases } = useQuery({
    queryKey: testCaseKeys.list(projectId, { limit: 100 }),
    queryFn: () => testCasesApi.list(projectId, { limit: 100 }),
    enabled: open && Boolean(projectId),
  });

  const eligibleCases = (testCasesData?.items ?? []).filter((tc) => tc.status !== "DEPRECATED");

  const toggleCase = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectAll = () => {
    if (selectedIds.length === eligibleCases.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(eligibleCases.map((tc) => tc.id));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError(tVal("tooShort", { min: 2 }));
      return;
    }
    if (selectedIds.length === 0) {
      setError(tVal("required"));
      return;
    }

    try {
      const created = await createRun.mutateAsync({
        name: name.trim(),
        environment: environment.trim() || null,
        description: description.trim() || null,
        testCaseIds: selectedIds,
      });
      setName("");
      setDescription("");
      setSelectedIds([]);
      onOpenChange(false);
      router.push(`/projects/${projectId}/test-runs/${created.id}`);
    } catch (err) {
      setError(translateError(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("createTitle")}</DialogTitle>
          <DialogDescription>{t("createDescription")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tr-name" className="mb-1 block text-xs font-medium text-secondary">
                {t("nameLabel")}
              </label>
              <Input
                id="tr-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("namePlaceholder")}
              />
            </div>

            <div>
              <label htmlFor="tr-env" className="mb-1 block text-xs font-medium text-secondary">
                {t("environmentLabel")}
              </label>
              <Input
                id="tr-env"
                value={environment}
                onChange={(e) => setEnvironment(e.target.value)}
                placeholder={t("environmentPlaceholder")}
              />
            </div>
          </div>

          <div>
            <label htmlFor="tr-desc" className="mb-1 block text-xs font-medium text-secondary">
              {tCommon("optional")}
            </label>
            <Input
              id="tr-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-medium text-secondary">
                {t("selectTestCases")} ({selectedIds.length})
              </span>
              {eligibleCases.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  {selectedIds.length === eligibleCases.length
                    ? tCommon("resetFilters")
                    : tCommon("all")}
                </button>
              )}
            </div>

            <div className="max-h-56 divide-y divide-border-subtle overflow-y-auto rounded-md border border-border-subtle bg-canvas">
              {loadingCases ? (
                <div className="p-4 text-center text-xs text-secondary">{tCommon("loading")}</div>
              ) : eligibleCases.length === 0 ? (
                <div className="p-4 text-center text-xs text-secondary">{tCommon("none")}</div>
              ) : (
                eligibleCases.map((tc) => {
                  const checked = selectedIds.includes(tc.id);
                  return (
                    <label
                      key={tc.id}
                      className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 hover:bg-elevated/60"
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCase(tc.id)}
                          className="h-4 w-4 rounded border-border-subtle accent-accent"
                        />
                        <span className="shrink-0 font-mono text-xs font-semibold text-accent">
                          {tc.code}
                        </span>
                        <span className="truncate text-xs text-primary">{tc.title}</span>
                      </div>
                      <Badge variant={tc.status === "NEEDS_REVIEW" ? "warning" : "neutral"}>
                        {tCommon(`enums.testCaseStatus.${tc.status}`)}
                      </Badge>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" disabled={createRun.isPending}>
              {createRun.isPending ? tCommon("creating") : t("createTitle")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
