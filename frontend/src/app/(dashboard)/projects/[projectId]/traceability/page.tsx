import { AppShell } from "@/components/layout/app-shell";
import { TraceabilityView } from "@/features/traceability/components/traceability-view";
import { Suspense } from "react";

export default async function TraceabilityPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return (
    <AppShell breadcrumb="Traceability">
      <Suspense
        fallback={
          <div className="space-y-3">
            <div className="h-8 w-56 animate-pulse rounded bg-elevated" />
            <div className="h-64 w-full animate-pulse rounded-lg bg-elevated" />
          </div>
        }
      >
        <TraceabilityView projectId={projectId} />
      </Suspense>
    </AppShell>
  );
}
