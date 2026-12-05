import { AppShell } from "@/components/layout/app-shell";
import { UsersWorkspace } from "@/features/users/components/users-workspace";
import { useTranslations } from "next-intl";
import { Suspense } from "react";

export default function UsersPage() {
  const t = useTranslations("users");

  return (
    <AppShell breadcrumb={t("breadcrumb")}>
      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-8 w-48 animate-pulse rounded bg-elevated" />
            <div className="h-64 w-full animate-pulse rounded-lg bg-elevated" />
          </div>
        }
      >
        <UsersWorkspace />
      </Suspense>
    </AppShell>
  );
}
