import { AppShell } from "@/components/layout/app-shell";

export default function TraceabilityLoading() {
  return (
    <AppShell breadcrumb="Traceability">
      <div className="space-y-3">
        <div className="h-8 w-56 animate-pulse rounded bg-elevated" />
        <div className="h-64 w-full animate-pulse rounded-lg bg-elevated" />
      </div>
    </AppShell>
  );
}
