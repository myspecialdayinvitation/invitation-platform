import type { ReactNode } from 'react';
import type { OrnamentKey } from '@/lib/catalog/theme';

/**
 * Inline SVG ornament families. Colors come from CSS (see renderer.css):
 *   .f  fill accent      .fp fill primary    .fs fill secondary (tint)
 *   .s  stroke accent    .sp stroke primary  .cut stroke surface (leaf cuts)
 * Everything is drawn on small grids so it stays crisp at any size.
 */
type Variant = 'crest' | 'divider' | 'corner';

const leaf = (x: number, y: number, rot: number, len = 8, cls = 'f', key?: string | number) => (
  <path
    key={key ?? `${x}-${y}-${rot}`}
    className={cls}
    d={`M0 0C${len * 0.25} ${-len * 0.38} ${len * 0.75} ${-len * 0.38} ${len} 0C${len * 0.75} ${len * 0.38} ${len * 0.25} ${len * 0.38} 0 0Z`}
    transform={`translate(${x} ${y}) rotate(${rot})`}
  />
);

const sparkle = (x: number, y: number, r = 4, cls = 'f', key?: string | number) => (
  <path
    key={key ?? `sp-${x}-${y}`}
    className={cls}
    d={`M${x} ${y - r}C${x + r * 0.15} ${y - r * 0.15} ${x + r * 0.15} ${y - r * 0.15} ${x + r} ${y}C${x + r * 0.15} ${y + r * 0.15} ${x + r * 0.15} ${y + r * 0.15} ${x} ${y + r}C${x - r * 0.15} ${y + r * 0.15} ${x - r * 0.15} ${y + r * 0.15} ${x - r} ${y}C${x - r * 0.15} ${y - r * 0.15} ${x - r * 0.15} ${y - r * 0.15} ${x} ${y - r}Z`}
  />
);

/** Center motifs, drawn in a 24x24 box. */
function motif(kind: OrnamentKey): ReactNode {
  switch (kind) {
    case 'hairline':
      return (
        <>
          <path className="s" d="M12 7 17 12 12 17 7 12Z" strokeWidth="0.9" />
          <circle className="f" cx="12" cy="12" r="1.1" />
        </>
      );
    case 'crown':
      return (
        <>
          <path className="f" d="M4 17 5 8.2l4.2 3.9L12 6l2.8 6.1L19 8.2l1 8.8Z" />
          <path className="f" d="M4.2 18.4h15.6v1.6H4.2z" />
          <circle className="f" cx="5" cy="7.2" r="1.2" />
          <circle className="f" cx="12" cy="4.9" r="1.3" />
          <circle className="f" cx="19" cy="7.2" r="1.2" />
          <circle className="fs" cx="12" cy="14.2" r="1.3" />
        </>
      );
    case 'clouds':
      return (
        <>
          <path
            className="fs"
            d="M6.5 17.5h11a3.6 3.6 0 0 0 .3-7.2 5.2 5.2 0 0 0-10-1.1A4.2 4.2 0 0 0 6.5 17.5Z"
          />
          <path
            className="s"
            strokeWidth="1"
            d="M6.5 17.5h11a3.6 3.6 0 0 0 .3-7.2 5.2 5.2 0 0 0-10-1.1A4.2 4.2 0 0 0 6.5 17.5Z"
          />
          {sparkle(19.5, 4.5, 2.2)}
          {sparkle(4, 6, 1.6)}
        </>
      );
    case 'floral':
      return (
        <>
          {leaf(10, 15, 200, 8)}
          {leaf(14, 15, -20, 8)}
          {leaf(9, 12.5, 160, 6)}
          {leaf(15, 12.5, 20, 6)}
          <circle className="fp" cx="12" cy="11" r="4.6" opacity="0.92" />
          <path
            className="cut"
            strokeWidth="0.9"
            d="M12 8.6c1.5 0 2.5 1 2.5 2.3 0 1.4-1.2 2.5-2.7 2.5-1.6 0-2.8-1.2-2.8-2.8 0-1.9 1.5-3.4 3.4-3.4"
          />
        </>
      );
    case 'emerald':
      return (
        <>
          <path className="s" strokeWidth="0.8" d="M12 2.5 21.5 12 12 21.5 2.5 12Z" />
          <path className="s" strokeWidth="0.8" d="M12 6.5 17.5 12 12 17.5 6.5 12Z" />
          <path className="f" d="M12 10 14 12 12 14 10 12Z" />
        </>
      );
    case 'classic':
      return (
        <>
          <circle className="s" cx="12" cy="12" r="6.5" strokeWidth="0.9" />
          <circle className="s" cx="12" cy="12" r="4.6" strokeWidth="0.6" />
          <path className="f" d="M12 9.6 14.4 12 12 14.4 9.6 12Z" />
          <path className="f" d="M1.5 12 4 10.8 4 13.2Z M22.5 12 20 10.8 20 13.2Z" />
        </>
      );
    case 'leaf':
      return (
        <>
          <path className="s" strokeWidth="1" d="M3 16C8 13 16 13 21 9" fill="none" />
          {leaf(6, 14.6, -120, 6)}
          {leaf(8, 14, 40, 6)}
          {leaf(11.5, 13, -110, 6)}
          {leaf(13.5, 12.6, 30, 6)}
          {leaf(17, 11.2, -100, 5.5)}
          {leaf(18.5, 10.4, 20, 5.5)}
        </>
      );
    case 'stars':
      return (
        <>
          <path className="fp" d="M4.5 8.2 11 11v2l-6.5 2.8Z M19.5 8.2 13 11v2l6.5 2.8Z" />
          <rect className="fp" x="10.6" y="10.2" width="2.8" height="3.6" rx="0.8" />
          {sparkle(4, 3.5, 1.8)}
          {sparkle(20, 20, 1.8)}
          {sparkle(20.5, 4, 1.2)}
        </>
      );
    case 'confetti':
      return (
        <>
          <path className="s" strokeWidth="0.8" fill="none" d="M12 14.6q-1.2 2 0 3.6t0 3.6" />
          <ellipse className="fp" cx="12" cy="8.6" rx="4.6" ry="5.6" />
          <path className="fp" d="M11 14.3h2l-1 1.2Z" />
          <ellipse className="cut" fill="none" strokeWidth="0.9" cx="10.2" cy="7" rx="1" ry="1.8" />
          <circle className="f" cx="3.5" cy="6" r="1.2" />
          <rect className="fs2" x="19" y="4" width="2.4" height="2.4" transform="rotate(25 20 5)" />
          <circle className="fs2" cx="4.5" cy="17" r="1" />
          <rect className="f" x="18.5" y="15.5" width="2.2" height="2.2" transform="rotate(-20 19.5 16.5)" />
        </>
      );
    case 'deco': {
      const rays = Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI - (i * Math.PI) / 8;
        return `M12 19L${(12 + Math.cos(a) * 9).toFixed(2)} ${(19 - Math.sin(a) * 9).toFixed(2)}`;
      }).join('');
      return (
        <>
          <path className="s" strokeWidth="0.7" d={rays} />
          <path className="s" strokeWidth="0.9" fill="none" d="M2.5 19a9.5 9.5 0 0 1 19 0" />
          <path className="s" strokeWidth="0.7" fill="none" d="M6 19a6 6 0 0 1 12 0" />
          <path className="f" d="M1 19.5h22v1H1z" />
        </>
      );
    }
    case 'twine':
      return (
        <>
          <path className="s" strokeWidth="0.9" fill="none" d="M12 21V5" />
          {leaf(12, 7, -60, 4.5, 'f', 'a')}
          {leaf(12, 7, -120, 4.5, 'f', 'b')}
          {leaf(12, 10.5, -55, 5, 'f', 'c')}
          {leaf(12, 10.5, -125, 5, 'f', 'd')}
          {leaf(12, 14, -50, 5, 'f', 'e')}
          {leaf(12, 14, -130, 5, 'f', 'g')}
          <ellipse className="fp" cx="12" cy="4.4" rx="1.2" ry="1.9" />
          <path
            className="sp"
            strokeWidth="0.9"
            fill="none"
            d="M12 17.5c-3-2.2-5-.6-3.6 1 1 1.1 2.6.2 3.6-1Zm0 0c3-2.2 5-.6 3.6 1-1 1.1-2.6.2-3.6-1Z"
          />
        </>
      );
    case 'grid':
      return (
        <>
          <path className="sp" strokeWidth="1.2" d="M12 5v14M5 12h14" />
          <rect className="f" x="3" y="3" width="3" height="3" />
          <rect className="f" x="18" y="18" width="3" height="3" />
          <rect className="s" strokeWidth="0.8" fill="none" x="18" y="3" width="3" height="3" />
          <rect className="s" strokeWidth="0.8" fill="none" x="3" y="18" width="3" height="3" />
        </>
      );
    case 'monstera':
      return (
        <>
          <path
            className="fp"
            d="M11 21.5C5 19.6 2.8 13 5.4 7.6 7.4 3.6 12.6 2.3 16 4.4c4 2.6 5 9 1.4 13.1-1.7 1.9-3.8 3.4-6.4 4Z"
          />
          <path
            className="cut"
            strokeWidth="1.1"
            fill="none"
            d="M11 21.5c.6-5 1.6-10 4.6-16.4M12.3 15 6 13.5M13.2 11.4 7.1 8.6M14.4 8.2l-4-3.3M12.4 17.3l5.4-1.4M13.6 12.8l5.6-2.3"
          />
        </>
      );
    case 'capiz':
      return (
        <>
          <path className="fs" d="M12 3 21 12 12 21 3 12Z" />
          <path
            className="s"
            strokeWidth="0.9"
            fill="none"
            d="M12 3 21 12 12 21 3 12ZM7.5 7.5l9 9M16.5 7.5l-9 9"
          />
          <circle className="f" cx="12" cy="12" r="1.4" />
        </>
      );
    case 'none':
    default:
      return null;
  }
}

/** Long divider (240 x 24) built from side rules + the family motif. */
function divider(kind: OrnamentKey): ReactNode {
  const center = <g transform="translate(108 0)">{motif(kind)}</g>;
  switch (kind) {
    case 'crown':
      return (
        <>
          <path className="s" strokeWidth="1" d="M30 12h52M158 12h52" />
          {sparkle(92, 12, 4)}
          {sparkle(148, 12, 4)}
          {center}
        </>
      );
    case 'classic':
      return (
        <>
          <path className="s" strokeWidth="0.8" d="M20 10.5h78M20 13.5h78M142 10.5h78M142 13.5h78" />
          {center}
        </>
      );
    case 'emerald':
      return (
        <>
          <path className="s" strokeWidth="0.7" d="M10 12h88M142 12h88M40 9h58M142 9h58M40 15h58M142 15h58" />
          {center}
        </>
      );
    case 'deco':
      return (
        <>
          <path
            className="s"
            strokeWidth="0.8"
            fill="none"
            d="M8 12h40l6-5h20l6 5h18M132 12h18l6-5h20l6 5h40"
          />
          <path className="s" strokeWidth="0.8" d="M8 15h90M142 15h90" />
          {center}
        </>
      );
    case 'twine':
      return (
        <>
          <path
            className="s"
            strokeWidth="1.1"
            strokeDasharray="5 3"
            strokeLinecap="round"
            d="M14 13c30-3 60 3 88-1M138 12c28 4 58-2 88 1"
          />
          {center}
        </>
      );
    case 'grid':
      return (
        <>
          <path className="s" strokeWidth="0.8" d="M10 12h90M140 12h90" />
          <path
            className="s"
            strokeWidth="0.8"
            d={Array.from({ length: 10 }, (_, i) => `M${10 + i * 10} 9v6M${140 + i * 10} 9v6`).join('')}
          />
          {center}
        </>
      );
    case 'confetti':
      return (
        <>
          {[18, 34, 50, 66, 82, 98, 142, 158, 174, 190, 206, 222].map((x, i) =>
            i % 3 === 0 ? (
              <circle key={x} className="f" cx={x} cy={12 + ((i % 2) * 2 - 1) * 2} r="1.6" />
            ) : i % 3 === 1 ? (
              <rect
                key={x}
                className="fp"
                x={x - 1.5}
                y="9.5"
                width="3"
                height="3"
                transform={`rotate(${i * 25} ${x} 11)`}
              />
            ) : (
              <circle key={x} className="fs2" cx={x} cy={12 + ((i % 2) * 2 - 1) * 3} r="1.3" />
            ),
          )}
          {center}
        </>
      );
    case 'capiz': {
      // Banderitas: two gentle swags of small pennants, plus a capiz pane.
      const flags = (x0: number, dir: 1 | -1) =>
        Array.from({ length: 6 }, (_, i) => {
          const x = x0 + dir * (8 + i * 15);
          const sag = Math.sin(((i + 0.5) / 6) * Math.PI) * 4;
          const y = 5 + sag;
          const cls = ['fp', 'f', 'fs3'][i % 3];
          return <path key={`${x0}-${i}`} className={cls} d={`M${x - 4.5} ${y}h9l-4.5 7Z`} />;
        });
      return (
        <>
          <path className="s" strokeWidth="0.7" fill="none" d="M4 5q47 8 96 0M140 5q47 8 96 0" />
          {flags(4, 1)}
          {flags(236, -1)}
          {center}
        </>
      );
    }
    case 'floral':
    case 'leaf':
      return (
        <>
          <path className="s" strokeWidth="0.9" fill="none" d="M18 13c26-4 54-4 82-1M140 12c28-3 56-3 82 1" />
          {[30, 52, 74, 92].map((x, i) => leaf(x, 12.6 - i * 0.2, i % 2 ? 35 : -35 - 180, 6, 'f', `l${x}`))}
          {[148, 166, 188, 210].map((x, i) => leaf(x, 12.2 + i * 0.2, i % 2 ? -35 : 35, 6, 'f', `r${x}`))}
          {center}
        </>
      );
    case 'monstera':
      return (
        <>
          <path className="s" strokeWidth="0.8" d="M24 12h74M142 12h74" />
          <g transform="translate(72 2) scale(.8)">{motif('monstera')}</g>
          <g transform="translate(168 2) scale(-.8 .8) translate(-24 0)">{motif('monstera')}</g>
          <g transform="translate(108 0)">
            {[0, 72, 144, 216, 288].map((a) => (
              <ellipse
                key={a}
                className="f"
                cx="12"
                cy="7.4"
                rx="3.2"
                ry="4.6"
                transform={`rotate(${a} 12 12)`}
              />
            ))}
            <circle className="fs3" cx="12" cy="12" r="1.8" />
          </g>
        </>
      );
    case 'clouds':
    case 'stars':
    case 'hairline':
    default:
      return (
        <>
          <path className="s" strokeWidth="0.8" d="M14 12h86M140 12h86" />
          {kind === 'stars' && (
            <>
              {sparkle(60, 12, 2.4)}
              {sparkle(180, 12, 2.4)}
            </>
          )}
          {center}
        </>
      );
  }
}

/** Corner flourish (64 x 64) for the top-left corner; CSS mirrors it for others. */
function corner(kind: OrnamentKey): ReactNode {
  switch (kind) {
    case 'floral':
      return (
        <>
          <path className="s" strokeWidth="1" fill="none" d="M4 60C4 30 24 8 58 4" />
          {leaf(6, 46, -80, 9)}
          {leaf(9, 36, -10, 8)}
          {leaf(14, 26, -95, 9)}
          {leaf(20, 18, -20, 8)}
          {leaf(30, 11, -110, 8)}
          {leaf(42, 7, -40, 8)}
          <circle className="fp" cx="10" cy="12" r="6" />
          <path
            className="cut"
            strokeWidth="0.9"
            fill="none"
            d="M10 9c1.8 0 3 1.2 3 2.7 0 1.6-1.4 3-3.2 3-1.9 0-3.3-1.4-3.3-3.3 0-2.2 1.8-4 4-4"
          />
          <circle className="fs" cx="22" cy="6" r="3" />
        </>
      );
    case 'leaf':
    case 'twine':
    case 'monstera':
      return (
        <>
          <path className="s" strokeWidth="1" fill="none" d="M4 60C6 30 26 8 60 4" />
          {[0, 1, 2, 3, 4].map((i) => leaf(6 + i * 9, 44 - i * 9.5, i % 2 ? -10 : -100, 8, 'f', i))}
        </>
      );
    case 'deco':
    case 'emerald':
      return (
        <>
          <path className="s" strokeWidth="1" fill="none" d="M4 60V4h56M10 52V10h42M16 40V16h24" />
          <path className="f" d="M4 4h8v8H4z" />
          <path className="s" strokeWidth="0.8" d="M16 16 28 28" />
        </>
      );
    case 'grid':
      return <path className="sp" strokeWidth="2" fill="none" d="M4 30V4h26" />;
    case 'classic':
    case 'hairline':
      return (
        <>
          <path className="s" strokeWidth="0.9" fill="none" d="M4 56V4h52M9 48V9h40" />
          <circle className="f" cx="9" cy="9" r="1.8" />
        </>
      );
    default:
      return (
        <>
          <path className="s" strokeWidth="1" fill="none" d="M4 58V18Q4 4 18 4h40" />
          <g transform="translate(4 4) scale(.75)">{motif(kind)}</g>
        </>
      );
  }
}

/** Larger hero crest: the motif framed by short flourishes. */
function crest(kind: OrnamentKey): ReactNode {
  return (
    <>
      {kind === 'capiz' ? (
        divider('capiz')
      ) : (
        <>
          <path className="s" strokeWidth="0.8" d="M40 12h58M142 12h58" />
          {kind === 'crown' ? (
            <>
              {sparkle(90, 12, 3.6)}
              {sparkle(150, 12, 3.6)}
            </>
          ) : null}
          <g transform="translate(102 -6) scale(1.5)">{motif(kind)}</g>
        </>
      )}
    </>
  );
}

export function Ornament({
  kind,
  variant,
  className,
}: {
  kind: OrnamentKey;
  variant: Variant;
  className?: string;
}) {
  if (kind === 'none') return null;
  const vb = variant === 'corner' ? '0 0 64 64' : variant === 'crest' ? '0 -8 240 40' : '0 0 240 24';
  const body = variant === 'corner' ? corner(kind) : variant === 'crest' ? crest(kind) : divider(kind);
  return (
    <svg
      className={`inv-orn inv-orn--${variant}${className ? ` ${className}` : ''}`}
      viewBox={vb}
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
    >
      {body}
    </svg>
  );
}

/** Small inline motif (24x24) e.g. for the envelope letter or seal. */
export function Motif({ kind, className }: { kind: OrnamentKey; className?: string }) {
  if (kind === 'none') return null;
  return (
    <svg
      className={`inv-orn inv-orn--motif${className ? ` ${className}` : ''}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {motif(kind)}
    </svg>
  );
}
