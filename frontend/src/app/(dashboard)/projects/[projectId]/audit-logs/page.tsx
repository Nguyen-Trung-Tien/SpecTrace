import { AppShell } from "@/components/layout/app-shell";
import { AuditLogsView } from "@/features/audit-logs/components/audit-logs-view";
import { Suspense } from "react";

export default async function AuditLogsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return (
    <AppShell breadcrumb="Audit Logs">
      <Suspense
        fallback={
          <div className="space-y-3">
            <div className="h-8 w-44 animate-pulse rounded bg-elevated" />
            <div className="h-64 w-full animate-pulse rounded-lg bg-elevated" />
          </div>
        }
      >
        <AuditLogsView projectId={projectId} />
      </Suspense>
    </AppShell>
  );
}
