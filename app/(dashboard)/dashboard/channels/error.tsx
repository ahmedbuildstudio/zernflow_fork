"use client";

export default function ChannelsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-8">
      <h1 className="text-2xl font-semibold">Channels could not be loaded</h1>
      <p className="text-muted-foreground">
        One saved Zernio key may need to be re-added. Your saved keys were not deleted.
      </p>
      <button className="w-fit rounded-md border px-4 py-2" onClick={() => reset()}>
        Try again
      </button>
    </main>
  );
}
