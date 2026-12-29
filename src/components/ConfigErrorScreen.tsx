import { Settings2 } from 'lucide-react';

/** Shown when the build is missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. */
export function ConfigErrorScreen({ message }: { message: string }) {
  return (
    <div className="bg-canvas flex min-h-dvh items-center justify-center p-4">
      <div role="alert" className="border-line bg-surface shadow-card max-w-lg rounded-2xl border p-8">
        <div className="bg-warning-soft text-warning mb-4 flex size-12 items-center justify-center rounded-2xl">
          <Settings2 className="size-6" aria-hidden />
        </div>
        <h1 className="font-display text-xl font-medium">The app is not configured yet</h1>
        <p className="text-ink-soft mt-2 text-sm">
          The connection to the database is missing. Set the <code>VITE_SUPABASE_URL</code> and{' '}
          <code>VITE_SUPABASE_ANON_KEY</code> repository variables (or <code>.env.local</code> for local
          development) and rebuild.
        </p>
        <p className="bg-sunken text-muted mt-3 rounded-lg px-3 py-2 font-mono text-xs">{message}</p>
      </div>
    </div>
  );
}
