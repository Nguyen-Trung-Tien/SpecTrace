"use client";

import { AlertTriangle } from "lucide-react";

interface RootErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function RootError({ error, reset }: RootErrorProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-border-subtle bg-surface p-6 text-center">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-danger-bg text-danger">
          <AlertTriangle className="h-5 w-5" strokeWidth={1.5} />
        </div>
        <h2 className="text-base font-semibold text-primary">Something went wrong</h2>
        <p className="mt-1.5 text-sm text-secondary">
          {error.message || "An unexpected application error occurred."}
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-xs text-muted">Digest: {error.digest}</p>
        ) : null}
        <button
          type="button"
          onClick={reset}
          className="mt-5 inline-flex items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
