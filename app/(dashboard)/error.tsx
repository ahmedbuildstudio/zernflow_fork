"use client";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex h-full items-center justify-center p-8">
      <div className="max-w-lg rounded-xl border border-border bg-card p-6 text-center">
        <h1 className="text-xl font-semibold">This section could not load</h1>
        <p className="mt-2 text-sm text-muted-foreground">A saved record may be unavailable or needs to be reconnected. No data was deleted.</p>
        <button className="mt-4 rounded-md border px-4 py-2 text-sm" onClick={() => reset()}>Try again</button>
      </div>
    </main>
  );
}
