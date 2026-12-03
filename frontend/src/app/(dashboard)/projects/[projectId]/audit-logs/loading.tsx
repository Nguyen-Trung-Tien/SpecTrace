import { AppShell } from "@/components/layout/app-shell";

export default function AuditLogsLoading() {
  return (
    <AppShell breadcrumb="Audit Logs">
      <div className="space-y-3">
        <div className="h-8 w-44 animate-pulse rounded bg-elevated" />
        <div className="h-64 w-full animate-pulse rounded-lg bg-elevated" />
      </div>
    </AppShell>
  );
}
