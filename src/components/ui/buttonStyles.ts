import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export const BUTTON_BASE =
  'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-colors duration-150 select-none disabled:cursor-not-allowed';

export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-white hover:bg-accent-hover disabled:bg-accent/45',
  secondary:
    'bg-surface text-ink border border-line-strong hover:bg-sunken hover:border-ink/30 disabled:text-muted disabled:hover:bg-surface',
  ghost: 'text-ink-soft hover:bg-sunken hover:text-ink disabled:text-muted',
  subtle: 'bg-accent-soft text-accent-ink hover:bg-accent/12',
  danger: 'bg-danger text-white hover:bg-danger/90 disabled:bg-danger/50',
};

/** md/lg/icon meet the 44 px touch target; sm grows to 44 px on touch screens. */
export const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 pointer-coarse:h-11 px-4 text-sm gap-1.5 rounded-full',
  md: 'h-11 px-5 text-[0.9375rem] gap-2 rounded-full',
  lg: 'h-12 px-6 text-base gap-2 rounded-full',
  icon: 'h-11 w-11 rounded-full',
};

/** Button look for links (`<Link className={buttonClass('secondary', 'sm')}>`). */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra?: string) {
  return cn(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], extra);
}
