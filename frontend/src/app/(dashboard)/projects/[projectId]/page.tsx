import { AppShell } from "@/components/layout/app-shell";
import { DashboardView } from "@/features/traceability/components/dashboard-view";
import { Suspense } from "react";

export default async function ProjectDashboardPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return (
    <AppShell breadcrumb="Dashboard">
      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-8 w-48 animate-pulse rounded bg-elevated" />
            <div className="h-64 w-full animate-pulse rounded-lg bg-elevated" />
          </div>
        }
      >
        <DashboardView projectId={projectId} />
      </Suspense>
    </AppShell>
  );
}
