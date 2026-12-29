import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';

export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <span
        className="bg-accent flex size-9 items-center justify-center rounded-xl text-white shadow-sm"
        aria-hidden
      >
        <Sparkles className="size-4.5" />
      </span>
      <span className="font-display text-ink text-lg leading-none font-medium tracking-tight">
        My Special Day
        <span className="text-muted mt-1 block font-sans text-[0.6875rem] font-medium tracking-[0.14em] uppercase">
          Invitations studio
        </span>
      </span>
    </div>
  );
}

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bg-canvas relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgb(138_58_74/0.10),transparent_65%)]"
      />
      <main className="relative w-full max-w-sm">
        <BrandMark className="mb-8 justify-center" />
        <div className="border-line bg-surface shadow-card rounded-2xl border p-6 sm:p-8">
          <h1 className="font-display text-ink text-xl font-medium">{title}</h1>
          {subtitle ? <p className="text-muted mt-1 text-sm">{subtitle}</p> : null}
          <div className="mt-6">{children}</div>
        </div>
        <p className="text-muted mt-6 text-center text-xs">
          Private admin area · access is limited to the site owner
        </p>
      </main>
    </div>
  );
}
