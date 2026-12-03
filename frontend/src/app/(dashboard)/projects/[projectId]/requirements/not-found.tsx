import { AppShell } from "@/components/layout/app-shell";
import Link from "next/link";

export default function RequirementsNotFound() {
  return (
    <AppShell breadcrumb="Requirements">
      <div className="rounded-lg border border-border-subtle bg-surface p-8 text-center">
        <h2 className="text-base font-semibold text-primary">Project or Requirement Not Found</h2>
        <p className="mt-1 text-xs text-muted">
          The requested resource does not exist or you do not have access.
        </p>
        <Link
          href="/projects"
          className="mt-4 inline-flex h-9 items-center rounded-md bg-accent px-4 text-xs font-medium text-white"
        >
          Back to Projects
        </Link>
      </div>
    </AppShell>
  );
}
