import { AppShell } from "@/components/layout/app-shell";
import Link from "next/link";

export default function TraceabilityNotFound() {
  return (
    <AppShell breadcrumb="Traceability">
      <div className="rounded-lg border border-border-subtle bg-surface p-8 text-center">
        <h2 className="text-base font-semibold text-primary">Traceability matrix not found</h2>
        <Link href="/projects" className="mt-3 inline-block text-xs text-accent hover:underline">
          Back to Projects
        </Link>
      </div>
    </AppShell>
  );
}
