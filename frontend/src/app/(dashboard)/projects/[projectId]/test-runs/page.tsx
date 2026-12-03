import { AppShell } from "@/components/layout/app-shell";
import { TestRunsList } from "@/features/test-runs/components/test-runs-list";
import { Suspense } from "react";

export default async function TestRunsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return (
    <AppShell breadcrumb="Test Runs">
      <Suspense
        fallback={
          <div className="space-y-3">
            <div className="h-8 w-48 animate-pulse rounded bg-elevated" />
            <div className="h-64 w-full animate-pulse rounded-lg bg-elevated" />
          </div>
        }
      >
        <TestRunsList projectId={projectId} />
      </Suspense>
    </AppShell>
  );
}
