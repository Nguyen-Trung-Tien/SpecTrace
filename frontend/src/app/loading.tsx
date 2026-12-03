export default function RootLoading() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="w-full max-w-xl space-y-3 rounded-lg border border-border-subtle bg-surface p-6">
        <div className="h-5 w-28 animate-pulse rounded bg-elevated" />
        <div className="h-7 w-2/3 animate-pulse rounded bg-elevated" />
        <div className="h-4 w-full animate-pulse rounded bg-elevated" />
      </div>
    </main>
  );
}
