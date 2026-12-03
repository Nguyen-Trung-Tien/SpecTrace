import { ProjectRoleSchema } from "@spectrace/shared";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="w-full max-w-xl rounded-lg border border-border-subtle bg-surface p-6">
        <div className="mb-3 flex items-center justify-between">
          <span className="rounded bg-accent-subtle px-2 py-1 font-mono text-xs font-medium text-accent">
            SPC-PHASE-0
          </span>
          <span className="rounded-full bg-success-bg px-2.5 py-0.5 text-xs font-medium text-success">
            READY
          </span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-primary">SpecTrace Workspace</h1>
        <p className="mt-2 text-sm text-secondary">
          Monorepo &amp; Infrastructure Skeleton initialized with Next.js App Router, React 19, and
          Tailwind CSS v4.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-border-subtle pt-4">
          {ProjectRoleSchema.options.map((role) => (
            <span
              key={role}
              className="rounded border border-border-subtle bg-elevated px-2 py-0.5 font-mono text-xs text-secondary"
            >
              {role}
            </span>
          ))}
        </div>
      </div>
    </main>
  );
}
