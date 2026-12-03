import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export default function TestRunDetailNotFound() {
  return (
    <AppShell breadcrumb="Test Run Execution">
      <div className="rounded-lg border border-border-subtle bg-surface p-8 text-center">
        <h2 className="text-base font-semibold text-primary">Test Run Not Found</h2>
        <p className="mt-1 text-xs text-secondary">
          This test run may have been deleted or belongs to another project.
        </p>
        <Button asChild size="sm" variant="outline" className="mt-4">
          <Link href="/projects">Back to Projects</Link>
        </Button>
      </div>
    </AppShell>
  );
}
