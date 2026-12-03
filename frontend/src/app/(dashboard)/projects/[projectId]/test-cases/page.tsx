import { AppShell } from "@/components/layout/app-shell";
import { TestCasesTable } from "@/features/test-cases/components/test-cases-table";
import { Suspense } from "react";

export default async function TestCasesPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return (
    <AppShell breadcrumb="Test Cases">
      <Suspense
        fallback={
          <div className="space-y-3">
            <div className="h-8 w-48 animate-pulse rounded bg-elevated" />
            <div className="h-64 w-full animate-pulse rounded-lg bg-elevated" />
          </div>
        }
      >
        <TestCasesTable projectId={projectId} />
      </Suspense>
    </AppShell>
  );
}
