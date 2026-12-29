import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Progressive disclosure: less-used settings stay folded away until needed.
 * `forceOpen` (e.g. a field inside has a validation error) keeps it open so
 * problems are never hidden.
 */
export function MoreOptions({
  label = 'More options',
  hint,
  forceOpen = false,
  defaultOpen = false,
  children,
  className,
}: {
  label?: string;
  hint?: ReactNode;
  forceOpen?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const shown = open || forceOpen;
  return (
    <div className={cn('border-line bg-surface rounded-xl border', className)} data-testid="more-options">
      <button
        type="button"
        aria-expanded={shown}
        aria-controls={id}
        onClick={() => setOpen(!shown)}
        className="hover:bg-sunken flex min-h-14 w-full items-center gap-3 rounded-xl px-5 py-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="text-ink block text-[0.9375rem] font-medium">{label}</span>
          {hint ? <span className="text-muted mt-0.5 block text-sm">{hint}</span> : null}
        </span>
        <ChevronDown
          className={cn('text-muted size-5 shrink-0 transition-transform', shown && 'rotate-180')}
          aria-hidden
        />
      </button>
      {shown ? (
        <div id={id} className="border-line space-y-6 border-t px-5 pt-5 pb-6">
          {children}
        </div>
      ) : null}
    </div>
  );
}
