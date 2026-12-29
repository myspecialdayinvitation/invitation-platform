import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';

export interface SubTab {
  label: string;
  to: string;
  /** Extra paths that also mark this tab as current. */
  match?: string[];
}

/** Quiet underline tabs used inside an area (My events, Guests, Designs). */
export function SubTabs({ label, tabs, className }: { label: string; tabs: SubTab[]; className?: string }) {
  const { pathname } = useLocation();
  const clean = pathname.replace(/\/+$/, '');
  return (
    <nav
      aria-label={label}
      className={cn('border-line -mx-4 mb-8 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0', className)}
    >
      <ul className="flex min-w-max gap-6">
        {tabs.map((t) => {
          const active = clean === t.to || !!t.match?.some((m) => clean === m || clean.startsWith(`${m}/`));
          return (
            <li key={t.to}>
              <Link
                to={t.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-11 items-center text-[0.9375rem] whitespace-nowrap transition-colors',
                  active ? 'text-ink font-medium' : 'text-ink-soft hover:text-ink',
                )}
              >
                {t.label}
                <span
                  aria-hidden
                  className={cn(
                    'absolute inset-x-0 -bottom-px h-0.5 rounded-full',
                    active ? 'bg-accent' : '',
                  )}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
