import { AppShell } from "@/components/layout/app-shell";

export default function TestRunDetailLoading() {
  return (
    <AppShell breadcrumb="Test Run Execution">
      <div className="space-y-4">
        <div className="h-20 w-full animate-pulse rounded-lg bg-elevated" />
        <div className="grid grid-cols-12 gap-4">
          <div className="col-span-4 h-96 animate-pulse rounded-lg bg-elevated" />
          <div className="col-span-8 h-96 animate-pulse rounded-lg bg-elevated" />
        </div>
      </div>
    </AppShell>
  );
}
