import { AppShell } from "@/components/layout/app-shell";
import { RequirementsTable } from "@/features/requirements/components/requirements-table";
import { Suspense } from "react";

export default async function RequirementsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return (
    <AppShell breadcrumb="Requirements">
      <Suspense
        fallback={
          <div className="space-y-3">
            <div className="h-8 w-48 animate-pulse rounded bg-elevated" />
            <div className="h-64 w-full animate-pulse rounded-lg bg-elevated" />
          </div>
        }
      >
        <RequirementsTable projectId={projectId} />
      </Suspense>
    </AppShell>
  );
}
