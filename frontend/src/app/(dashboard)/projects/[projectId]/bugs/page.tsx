import { AppShell } from "@/components/layout/app-shell";
import { BugsWorkspace } from "@/features/bugs/components/bugs-workspace";
import { Suspense } from "react";

export default async function BugsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return (
    <AppShell breadcrumb="Bugs">
      <Suspense
        fallback={
          <div className="space-y-3">
            <div className="h-8 w-48 animate-pulse rounded bg-elevated" />
            <div className="h-64 w-full animate-pulse rounded-lg bg-elevated" />
          </div>
        }
      >
        <BugsWorkspace projectId={projectId} />
      </Suspense>
    </AppShell>
  );
}
