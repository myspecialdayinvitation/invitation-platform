import { useId } from 'react';
import { cn } from '@/lib/utils';
import { BRAND } from './brand';

/**
 * My Special Day brand logo: an invitation card rising out of an open gift
 * box (lid tilted open, ribbon bow). ONE component for every placement so the
 * logo can be swapped in a single file.
 *
 * - `variant="full"`     mark + wordmark (default)
 * - `variant="mark"`     the symbol only (square)
 * - `variant="wordmark"` the name only
 * - `tone="color"`       plum / blush / gold on light backgrounds (default)
 * - `tone="mono"`        single colour (`currentColor`), for dark or busy backgrounds
 * - `size`               height of the mark in px (wordmark scales with it)
 *
 * The geometry mirrors public/brand/mark.svg (used for the PNG app icons and
 * OG image); keep both in sync. See docs/brand.md for usage rules.
 */

type Variant = 'full' | 'mark' | 'wordmark';
type Tone = 'color' | 'mono';

export function LogoMark({
  size = 32,
  tone = 'color',
  title,
  className,
}: {
  size?: number;
  tone?: Tone;
  /** Accessible name; omit when the mark sits next to visible brand text. */
  title?: string;
  className?: string;
}) {
  const titleId = useId();
  const clipId = `${useId().replace(/[^a-zA-Z0-9_-]/g, '')}-clip`;
  const mono = tone === 'mono';
  const line = mono ? 'currentColor' : BRAND.ink;
  const paper = mono ? 'none' : BRAND.paper;
  const blush = mono ? 'none' : BRAND.blush;
  const berry = mono ? 'currentColor' : BRAND.berry;
  const gold = mono ? 'currentColor' : BRAND.gold;
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-labelledby={title ? titleId : undefined}
      focusable="false"
      data-testid="logo-mark"
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <g transform="translate(1 1)">
        <clipPath id={clipId}>
          <rect x="0" y="0" width="48" height="27" />
        </clipPath>
        {/* invitation card rising out of the box (clipped at the box opening) */}
        <g clipPath={`url(#${clipId})`}>
          <g transform="rotate(7 28 18)">
            <rect x="19.5" y="6" width="17" height="23" rx="2" fill={paper} stroke={line} strokeWidth="2" />
            <path
              d="M28 20.4c-2.3-1.5-3.9-3-3.9-4.7 0-1.2.9-2.2 2.1-2.2.8 0 1.4.4 1.8 1 .4-.6 1-1 1.8-1 1.2 0 2.1 1 2.1 2.2 0 1.7-1.6 3.2-3.9 4.7z"
              fill={berry}
            />
          </g>
        </g>
        {/* box */}
        <rect x="9" y="27" width="30" height="15" rx="2" fill={blush} />
        <rect x="21.75" y="27" width="4.5" height="15" fill={berry} />
        <rect x="9" y="27" width="30" height="15" rx="2" stroke={line} strokeWidth="2" />
        {/* open lid, hinged on the left, with the bow */}
        <g transform="rotate(-34 8 27)">
          <rect x="6" y="21" width="19" height="6" rx="1.5" fill={blush} />
          <rect x="13.25" y="21" width="4.5" height="6" fill={berry} />
          <rect x="6" y="21" width="19" height="6" rx="1.5" stroke={line} strokeWidth="2" />
          <path
            d="M15.5 21c-3-4.8-8.2-4.9-7.4-1.5.5 1.9 3.8 2 7.4 1.5zM15.5 21c3-4.8 8.2-4.9 7.4-1.5-.5 1.9-3.8 2-7.4 1.5z"
            fill={mono ? 'none' : gold}
            stroke={line}
            strokeWidth="1.8"
          />
        </g>
        {/* playful 4-color confetti sparkles */}
        {!mono ? (
          <g>
            <circle cx="38.5" cy="7.5" r="2.2" fill={BRAND.blue} />
            <circle cx="42.5" cy="17.5" r="1.8" fill={BRAND.green} />
            <path
              d="M41.5 10.2l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z"
              fill={BRAND.gold}
            />
          </g>
        ) : null}
      </g>
    </svg>
  );
}

export function Logo({
  variant = 'full',
  tone = 'color',
  size = 32,
  className,
}: {
  variant?: Variant;
  tone?: Tone;
  size?: number;
  className?: string;
}) {
  if (variant === 'mark')
    return <LogoMark size={size} tone={tone} title={BRAND.name} className={className} />;
  const word = (
    <span
      className={cn(
        'font-display leading-none font-medium tracking-[-0.015em] whitespace-nowrap',
        tone === 'color' && 'text-ink',
      )}
      style={{ fontSize: Math.round(size * 0.6) }}
    >
      {BRAND.name}
    </span>
  );
  if (variant === 'wordmark') return <span className={cn('inline-flex', className)}>{word}</span>;
  return (
    <span
      className={cn('inline-flex items-center', className)}
      style={{ gap: Math.round(size * 0.3) }}
      data-testid="brand-logo"
    >
      <LogoMark size={size} tone={tone} />
      {word}
    </span>
  );
}
