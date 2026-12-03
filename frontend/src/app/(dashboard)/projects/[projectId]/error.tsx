"use client";

import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { useTranslations } from "next-intl";

export default function ProjectDashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const tCommon = useTranslations("common");
  const tNav = useTranslations("nav");
  return (
    <AppShell breadcrumb={tNav("dashboard")}>
      <div className="rounded-lg border border-danger/40 bg-danger-bg p-6 text-center">
        <h2 className="text-base font-semibold text-danger">{tCommon("somethingWentWrong")}</h2>
        <p className="mt-1 text-xs text-secondary">{error.message}</p>
        <Button size="sm" variant="outline" className="mt-4" onClick={reset}>
          {tCommon("retry")}
        </Button>
      </div>
    </AppShell>
  );
}
