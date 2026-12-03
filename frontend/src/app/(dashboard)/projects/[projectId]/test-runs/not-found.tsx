import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export default function TestRunsNotFound() {
  return (
    <AppShell breadcrumb="Test Runs">
      <div className="rounded-lg border border-border-subtle bg-surface p-8 text-center">
        <h2 className="text-base font-semibold text-primary">Test Runs Not Found</h2>
        <p className="mt-1 text-xs text-secondary">
          The requested project or test run could not be found.
        </p>
        <Button asChild size="sm" variant="outline" className="mt-4">
          <Link href="/projects">Back to Projects</Link>
        </Button>
      </div>
    </AppShell>
  );
}
