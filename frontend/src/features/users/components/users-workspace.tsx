"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import { useFormattedDate, useTranslateError } from "@/lib/i18n-helpers";
import { useAuthStore } from "@/stores/auth.store";
import type { ProjectSummary } from "@spectrace/shared";
import { useQuery } from "@tanstack/react-query";
import { Search, ShieldAlert, UserCheck, UserPlus, UserX } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useUpdateUserStatus, useUsersList } from "../hooks/use-users";
import { CreateUserDialog } from "./create-user-dialog";

export function UsersWorkspace() {
  const t = useTranslations("users");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const { dateOnly } = useFormattedDate();
  const { user: currentUser } = useAuthStore();

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const isActiveParam = searchParams.get("isActive");
  const isActiveFilter =
    isActiveParam === "true" || isActiveParam === "false" ? isActiveParam : undefined;
  const page = Number(searchParams.get("page") ?? "1") || 1;

  const [createOpen, setCreateOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  const { data: projects, isLoading: isProjectsLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiClient.get<ProjectSummary[]>("/projects"),
  });

  const adminProjects = projects?.filter((p) => p.myRole === "ADMIN") ?? [];
  const isAnyAdmin = adminProjects.length > 0;

  const { data, isLoading, isError, error } = useUsersList(
    {
      page,
      limit: 20,
      q: q || undefined,
      isActive: isActiveFilter,
    },
    isAnyAdmin,
  );

  const updateStatusMutation = useUpdateUserStatus();

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleToggleStatus = async (userId: string, nextActive: boolean) => {
    setFeedback(null);
    try {
      await updateStatusMutation.mutateAsync({
        userId,
        payload: { isActive: nextActive },
      });
      setFeedback({ type: "success", message: t("statusUpdatedSuccess") });
    } catch (err) {
      setFeedback({ type: "error", message: translateError(err) });
    }
  };

  if (!isProjectsLoading && !isAnyAdmin) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border-subtle bg-surface p-8 text-center">
        <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-warning" />
        <h1 className="text-base font-semibold text-primary">{t("forbiddenTitle")}</h1>
        <p className="mt-1 text-xs text-secondary">{t("forbiddenDescription")}</p>
      </div>
    );
  }

  const usersList = data?.items ?? [];
  const pagination = data?.pagination;

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-primary">{t("title")}</h1>
          <p className="text-xs text-secondary">{t("subtitle")}</p>
        </div>

        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <UserPlus className="mr-1.5 h-4 w-4" />
          {t("newUser")}
        </Button>
      </div>

      {feedback && (
        <div
          className={
            feedback.type === "error"
              ? "rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger"
              : "rounded-md border border-success/40 bg-success-bg px-3 py-2 text-xs text-success"
          }
        >
          {feedback.message}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-surface p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted" />
          <Input
            value={q}
            onChange={(e) => updateParams({ q: e.target.value, page: "1" })}
            placeholder={t("searchPlaceholder")}
            className="pl-8"
          />
        </div>

        <select
          value={isActiveFilter ?? ""}
          onChange={(e) => updateParams({ isActive: e.target.value || null, page: "1" })}
          className="h-9 rounded-md border border-border-subtle bg-canvas px-2.5 text-xs text-primary"
        >
          <option value="">{t("allStatuses")}</option>
          <option value="true">{t("statusActive")}</option>
          <option value="false">{t("statusDisabled")}</option>
        </select>
      </div>

      {isError && (
        <div className="rounded-lg border border-danger/40 bg-danger-bg p-4 text-sm text-danger">
          {translateError(error)}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-border-subtle bg-elevated text-xs uppercase text-muted">
              <tr>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">{t("nameColumn")}</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">{t("emailColumn")}</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">{t("statusColumn")}</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">{t("createdColumn")}</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-right font-medium">
                  {t("actionsColumn")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {isLoading || isProjectsLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-muted">
                    {tCommon("loading")}
                  </td>
                </tr>
              ) : usersList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-muted">
                    {t("emptyTitle")}
                  </td>
                </tr>
              ) : (
                usersList.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <tr key={u.id} className="transition-colors hover:bg-hover/40">
                      <td className="px-4 py-3 font-medium text-primary">{u.fullName}</td>
                      <td className="px-4 py-3 font-mono text-xs text-secondary">{u.email}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge variant={u.isActive ? "success" : "neutral"}>
                          {u.isActive ? t("statusActive") : t("statusDisabled")}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-secondary">
                        {dateOnly(u.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isSelf || updateStatusMutation.isPending}
                          onClick={() => void handleToggleStatus(u.id, !u.isActive)}
                        >
                          {u.isActive ? (
                            <>
                              <UserX className="mr-1.5 h-3.5 w-3.5 text-danger" />
                              {t("disableAction")}
                            </>
                          ) : (
                            <>
                              <UserCheck className="mr-1.5 h-3.5 w-3.5 text-success" />
                              {t("activateAction")}
                            </>
                          )}
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border-subtle px-4 py-2.5 text-xs text-secondary">
            <span>
              {tCommon("pageOf", { page: pagination.page, totalPages: pagination.totalPages })}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!pagination.hasPrevPage}
                onClick={() => updateParams({ page: String(page - 1) })}
              >
                {tCommon("previous")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!pagination.hasNextPage}
                onClick={() => updateParams({ page: String(page + 1) })}
              >
                {tCommon("next")}
              </Button>
            </div>
          </div>
        )}
      </div>

      <CreateUserDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        adminProjects={adminProjects}
        onCreated={() => setFeedback({ type: "success", message: t("createSuccess") })}
      />
    </div>
  );
}
