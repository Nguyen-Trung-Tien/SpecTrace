import { AppShell } from "@/components/layout/app-shell";

export default function ProjectDashboardLoading() {
  return (
    <AppShell breadcrumb="Dashboard">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {["kpi-1", "kpi-2", "kpi-3", "kpi-4"].map((key) => (
            <div key={key} className="h-28 animate-pulse rounded-lg bg-elevated" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-lg bg-elevated" />
      </div>
    </AppShell>
  );
}
