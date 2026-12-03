"use client";

import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";

export default function ProjectDashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <AppShell breadcrumb="Dashboard">
      <div className="rounded-lg border border-danger/40 bg-danger-bg p-6 text-center">
        <h2 className="text-base font-semibold text-danger">Failed to load Dashboard</h2>
        <p className="mt-1 text-xs text-secondary">{error.message}</p>
        <Button size="sm" variant="outline" className="mt-4" onClick={reset}>
          Try again
        </Button>
      </div>
    </AppShell>
  );
}
