import { AppShell } from "@/components/layout/app-shell";

export default function RequirementsLoading() {
  return (
    <AppShell breadcrumb="Requirements">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="h-7 w-44 animate-pulse rounded bg-elevated" />
          <div className="h-9 w-36 animate-pulse rounded bg-elevated" />
        </div>
        <div className="h-14 w-full animate-pulse rounded-lg bg-elevated" />
        <div className="space-y-2 rounded-lg border border-border-subtle bg-surface p-4">
          {["sk-1", "sk-2", "sk-3", "sk-4", "sk-5", "sk-6"].map((id) => (
            <div key={id} className="h-10 w-full animate-pulse rounded bg-elevated" />
          ))}
        </div>
      </div>
    </AppShell>
  );
}
