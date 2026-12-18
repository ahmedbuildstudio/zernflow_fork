import { isSupabaseServerConfigured } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default function SetupPage() {
  // If configured, no need for setup page.
  if (isSupabaseServerConfigured()) redirect("/login");

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl items-center px-6 py-16">
      <div className="w-full space-y-6 rounded-xl border border-border bg-background p-6">
        <div>
          <h1 className="text-2xl font-semibold">Setup required</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            ZernFlow is running, but Supabase environment variables are missing.
          </p>
        </div>

        <div className="space-y-2 text-sm">
          <p className="font-medium">1) Create <code className="rounded bg-muted px-1 py-0.5">.env.local</code> in the project root</p>
          <p className="text-muted-foreground">Copy from <code className="rounded bg-muted px-1 py-0.5">.env.example</code> and fill these values:</p>
          <pre className="overflow-auto rounded-lg bg-muted p-3 text-xs">
{`NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ENCRYPTION_SECRET=
CRON_SECRET=
NEXT_PUBLIC_APP_URL=http://localhost:3000`}
          </pre>
        </div>

        <div className="space-y-2 text-sm">
          <p className="font-medium">2) Apply database migrations in Supabase SQL Editor</p>
          <p className="text-muted-foreground">
            Run the merged SQL I provided (includes <code className="rounded bg-muted px-1 py-0.5">00018_workspace_ai_provider.sql</code> and <code className="rounded bg-muted px-1 py-0.5">00019_workspace_zernio_keys.sql</code>).
          </p>
        </div>

        <div className="space-y-2 text-sm">
          <p className="font-medium">3) Restart the dev server</p>
          <pre className="overflow-auto rounded-lg bg-muted p-3 text-xs">npm run dev</pre>
          <p className="text-muted-foreground">Then open <a className="underline" href="/login">/login</a>.</p>
        </div>
      </div>
    </main>
  );
}
