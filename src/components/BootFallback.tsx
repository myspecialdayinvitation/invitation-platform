/** Shown while the first (lazy) route module loads - avoids a blank flash. */
export function BootFallback() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#fbf8f5]" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <span
        className="size-7 animate-spin rounded-full border-2 border-[#e9dfe5] border-t-[#5b2a4e]"
        aria-hidden
      />
    </div>
  );
}
