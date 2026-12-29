import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/Logo';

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
    <div className="bg-canvas flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <main className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo size={40} />
        </div>
        <div className="border-line bg-surface rounded-2xl border p-6 sm:p-8">
          <h1 className="text-ink text-2xl font-medium tracking-tight">{title}</h1>
          {subtitle ? <p className="text-muted mt-2 text-sm">{subtitle}</p> : null}
          <div className="mt-6">{children}</div>
        </div>
        <p className="text-muted mt-6 text-center text-xs">
          Private admin area · access is limited to the site owner
        </p>
      </main>
    </div>
  );
}
