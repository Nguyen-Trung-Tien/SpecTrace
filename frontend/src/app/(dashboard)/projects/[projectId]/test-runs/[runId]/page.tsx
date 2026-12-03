import { AppShell } from "@/components/layout/app-shell";
import { TestRunExecution } from "@/features/test-runs/components/test-run-execution";

export default async function TestRunDetailPage({
  params,
}: {
  params: Promise<{ projectId: string; runId: string }>;
}) {
  const { projectId, runId } = await params;

  return (
    <AppShell breadcrumb="Test Run Execution">
      <TestRunExecution projectId={projectId} runId={runId} />
    </AppShell>
  );
}
