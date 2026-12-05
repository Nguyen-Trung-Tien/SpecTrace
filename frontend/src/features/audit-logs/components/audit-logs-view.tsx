"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useFormattedDate, useTranslateError } from "@/lib/i18n-helpers";
import {
  type AuditAction,
  AuditActionSchema,
  type AuditEntityType,
  AuditEntityTypeSchema,
} from "@spectrace/shared";
import { Activity } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuditLogs } from "../hooks/use-audit-logs";

export function AuditLogsView({ projectId }: { projectId: string }) {
  const t = useTranslations("auditLogs");
  const tCommon = useTranslations("common");
  const { dateTime } = useFormattedDate();
  const translateError = useTranslateError();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const entityTypeParam = searchParams.get("entityType") ?? "";
  const actionParam = searchParams.get("action") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const entityType = AuditEntityTypeSchema.safeParse(entityTypeParam).success
    ? (entityTypeParam as AuditEntityType)
    : undefined;
  const action = AuditActionSchema.safeParse(actionParam).success
    ? (actionParam as AuditAction)
    : undefined;

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (!value || (key === "page" && value === "1")) {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  };

  const { data, isLoading, isError, error } = useAuditLogs(projectId, {
    page,
    limit: 25,
    entityType,
    action,
  });

  const items = data?.items ?? [];
  const pagination = data?.pagination;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-primary">{t("title")}</h1>
          <p className="text-xs text-secondary">{t("subtitle")}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            aria-label={t("entityColumn")}
            value={entityType ?? ""}
            onChange={(e) => updateParams({ entityType: e.target.value || null, page: "1" })}
            className="h-8 rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-primary focus:outline-none focus:ring-2 focus:ring-accent/40"
          >
            <option value="">{t("allEntities")}</option>
            {AuditEntityTypeSchema.options.map((opt) => (
              <option key={opt} value={opt}>
                {tCommon(`enums.auditEntityType.${opt}`)}
              </option>
            ))}
          </select>

          <select
            aria-label={t("actionColumn")}
            value={action ?? ""}
            onChange={(e) => updateParams({ action: e.target.value || null, page: "1" })}
            className="h-8 rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-primary focus:outline-none focus:ring-2 focus:ring-accent/40"
          >
            <option value="">{t("allActions")}</option>
            {AuditActionSchema.options.map((opt) => (
              <option key={opt} value={opt}>
                {tCommon(`enums.auditAction.${opt}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isError && (
        <div className="rounded-lg border border-danger/40 bg-danger-bg p-4 text-sm text-danger">
          {translateError(error)}
        </div>
      )}

      <div className="rounded-lg border border-border-subtle bg-surface divide-y divide-border-subtle">
        {isLoading ? (
          <div className="p-6 text-center text-xs text-muted">{tCommon("loading")}</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">{t("emptyTitle")}</div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-4 px-4 py-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-elevated text-accent">
                  <Activity className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-primary">
                      {item.actorName ?? item.actorEmail ?? t("systemActor")}
                    </span>
                    <Badge variant="accent" className="font-mono text-[10px]">
                      {tCommon(`enums.auditAction.${item.action}`)}
                    </Badge>
                    <Badge variant="neutral" className="font-mono text-[10px]">
                      {tCommon(`enums.auditEntityType.${item.entityType}`)}
                    </Badge>
                    {item.entityCode && (
                      <span className="font-mono font-semibold text-primary">
                        {item.entityCode}
                      </span>
                    )}
                  </div>
                  {Object.keys(item.diffJson).length > 0 && (
                    <pre className="w-full max-w-3xl whitespace-pre-wrap break-all rounded bg-elevated px-2.5 py-1.5 font-mono text-[11px] text-secondary">
                      {JSON.stringify(item.diffJson)}
                    </pre>
                  )}
                </div>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-muted">
                {dateTime(item.createdAt)}
              </span>
            </div>
          ))
        )}
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-secondary">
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
  );
}
