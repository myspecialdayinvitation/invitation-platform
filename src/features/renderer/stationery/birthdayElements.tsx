import type { CardAccent, MilestoneBadge, OrnamentKey, PageDecor } from '@/lib/catalog/theme';

/**
 * Original vector artwork for 1st-birthday & celebration cards.
 * Every fill/stroke binds to the active invitation palette via CSS vars
 * (--inv-primary, --inv-accent, --inv-secondary, --st-card, etc.) so elements
 * harmonize automatically with any theme or custom color palette.
 */

export function MilestoneBadgeArt({
  kind,
  className,
}: {
  kind: MilestoneBadge;
  className?: string;
}) {
  if (kind === 'none') return null;
  const cls = `sc-milestone${className ? ` ${className}` : ''}`;

  switch (kind) {
    case 'one-crown':
      return (
        <svg className={cls} viewBox="0 0 120 112" aria-hidden="true" data-badge="one-crown">
          {/* soft halo */}
          <circle cx="60" cy="62" r="38" style={{ fill: 'var(--inv-secondary)', opacity: 0.72 }} />
          {/* sparkles */}
          <path
            d="M22 44 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z M98 34 l1.8 4.2 4.2 1.8 -4.2 1.8 -1.8 4.2 -1.8 -4.2 -4.2 -1.8 4.2 -1.8 Z M94 84 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5 Z"
            style={{ fill: 'var(--inv-accent)' }}
          />
          {/* delicate gold crown tilted above the "1" */}
          <g transform="translate(60 22) rotate(11)">
            <path
              d="M-20 10 L-17 -5 L-8 3 L0 -10 L8 3 L17 -5 L20 10 Z"
              style={{ fill: 'var(--inv-accent)', stroke: 'var(--inv-primary)', strokeWidth: 1.5, strokeLinejoin: 'round' }}
            />
            <rect
              x="-20"
              y="10"
              width="40"
              height="4.5"
              rx="2"
              style={{ fill: 'var(--inv-accent)', stroke: 'var(--inv-primary)', strokeWidth: 1.2 }}
            />
            <circle cx="-17" cy="-6" r="2.2" style={{ fill: 'var(--st-card)', stroke: 'var(--inv-accent)', strokeWidth: 1.4 }} />
            <circle cx="0" cy="-11" r="2.5" style={{ fill: 'var(--st-card)', stroke: 'var(--inv-accent)', strokeWidth: 1.4 }} />
            <circle cx="17" cy="-6" r="2.2" style={{ fill: 'var(--st-card)', stroke: 'var(--inv-accent)', strokeWidth: 1.4 }} />
          </g>
          {/* big bold serif-inspired "1" */}
          <path
            d="M44 49 L62 38 L66 38 L66 86 L76 86 L76 92 L45 92 L45 86 L55 86 L55 51 L47 56 Z"
            style={{ fill: 'var(--inv-primary)', opacity: 0.92 }}
          />
          {/* subtle inner highlight */}
          <path d="M58 46 L58 84" style={{ stroke: 'var(--st-card)', strokeWidth: 2, opacity: 0.45, strokeLinecap: 'round' }} />
        </svg>
      );

    case 'one-floral':
      return (
        <svg className={cls} viewBox="0 0 120 112" aria-hidden="true" data-badge="one-floral">
          <circle cx="60" cy="58" r="39" style={{ fill: 'var(--inv-secondary)', opacity: 0.55 }} />
          {/* soft leafy spray */}
          <g style={{ fill: 'var(--inv-accent)', opacity: 0.65 }}>
            <ellipse cx="32" cy="70" rx="11" ry="5" transform="rotate(-35 32 70)" />
            <ellipse cx="26" cy="56" rx="10" ry="4.5" transform="rotate(-65 26 56)" />
            <ellipse cx="88" cy="70" rx="11" ry="5" transform="rotate(35 88 70)" />
            <ellipse cx="94" cy="56" rx="10" ry="4.5" transform="rotate(65 94 56)" />
            <ellipse cx="42" cy="86" rx="10" ry="4.5" transform="rotate(-12 42 86)" />
            <ellipse cx="78" cy="86" rx="10" ry="4.5" transform="rotate(12 78 86)" />
          </g>
          {/* number "1" */}
          <path
            d="M44 35 L62 24 L66 24 L66 78 L77 78 L77 85 L45 85 L45 78 L55 78 L55 37 L47 42 Z"
            style={{ fill: 'var(--inv-primary)', opacity: 0.9 }}
          />
          {/* blooming flowers at base */}
          {[
            [38, 82, 10],
            [82, 82, 10],
            [60, 88, 12],
          ].map(([cx, cy, r], i) => (
            <g key={i} transform={`translate(${cx} ${cy})`}>
              {[0, 72, 144, 216, 288].map((deg) => (
                <ellipse
                  key={deg}
                  cx="0"
                  cy={-r! * 0.55}
                  rx={r! * 0.42}
                  ry={r! * 0.52}
                  transform={`rotate(${deg})`}
                  style={{
                    fill: i === 1 ? 'var(--inv-secondary)' : 'var(--inv-primary)',
                    opacity: i === 1 ? 0.95 : 0.72,
                    stroke: 'var(--st-card)',
                    strokeWidth: 0.8,
                  }}
                />
              ))}
              <circle r={r! * 0.28} style={{ fill: 'var(--inv-accent)' }} />
            </g>
          ))}
        </svg>
      );

    case 'one-balloons':
      return (
        <svg className={cls} viewBox="0 0 120 112" aria-hidden="true" data-badge="one-balloons">
          {/* strings */}
          <g style={{ fill: 'none', stroke: 'var(--inv-accent)', strokeWidth: 1.3, strokeLinecap: 'round' }}>
            <path d="M29 50 Q38 74 52 94" />
            <path d="M91 46 Q82 74 68 94" />
            <path d="M46 28 Q52 60 58 94" />
          </g>
          {/* side balloons */}
          <g>
            <ellipse cx="29" cy="36" rx="14" ry="17" style={{ fill: 'var(--inv-secondary)', stroke: 'var(--inv-primary)', strokeWidth: 1.2 }} />
            <ellipse cx="24" cy="30" rx="3" ry="5" transform="rotate(20 24 30)" style={{ fill: 'var(--st-card)', opacity: 0.65 }} />
            <ellipse cx="91" cy="32" rx="13" ry="16" style={{ fill: 'var(--inv-accent)', opacity: 0.82 }} />
            <ellipse cx="86" cy="26" rx="2.8" ry="4.5" transform="rotate(20 86 26)" style={{ fill: 'var(--st-card)', opacity: 0.6 }} />
            <ellipse cx="46" cy="18" rx="10" ry="12" style={{ fill: 'var(--inv-primary)', opacity: 0.7 }} />
          </g>
          {/* badge medallion + "1" */}
          <circle cx="60" cy="64" r="29" style={{ fill: 'var(--st-card)', stroke: 'var(--inv-accent)', strokeWidth: 2 }} />
          <circle cx="60" cy="64" r="24.5" style={{ fill: 'var(--inv-secondary)', opacity: 0.45 }} />
          <path
            d="M49 52 L61 44 L64 44 L64 78 L72 78 L72 83 L49 83 L49 78 L56.5 78 L56.5 53.5 L51 57 Z"
            style={{ fill: 'var(--inv-primary)' }}
          />
          {/* bow tie below */}
          <path d="M60 94 l-9 -5 v10 Z M60 94 l9 -5 v10 Z" style={{ fill: 'var(--inv-accent)' }} />
          <circle cx="60" cy="94" r="2.6" style={{ fill: 'var(--inv-primary)' }} />
        </svg>
      );

    case 'one-ribbon':
      return (
        <svg className={cls} viewBox="0 0 132 104" aria-hidden="true" data-badge="one-ribbon">
          {/* stars around */}
          <path
            d="M66 10 l2.4 5.2 5.6 0.6 -4.2 3.8 1.2 5.5 -5 -2.8 -5 2.8 1.2 -5.5 -4.2 -3.8 5.6 -0.6 Z"
            style={{ fill: 'var(--inv-accent)' }}
          />
          <circle cx="38" cy="20" r="2.2" style={{ fill: 'var(--inv-accent)', opacity: 0.7 }} />
          <circle cx="94" cy="20" r="2.2" style={{ fill: 'var(--inv-accent)', opacity: 0.7 }} />
          {/* ribbon tails */}
          <path
            d="M24 46 L8 46 L17 61 L8 76 L32 76 Z"
            style={{ fill: 'var(--inv-secondary)', stroke: 'var(--inv-accent)', strokeWidth: 1.4, strokeLinejoin: 'round' }}
          />
          <path
            d="M108 46 L124 46 L115 61 L124 76 L100 76 Z"
            style={{ fill: 'var(--inv-secondary)', stroke: 'var(--inv-accent)', strokeWidth: 1.4, strokeLinejoin: 'round' }}
          />
          {/* center banner */}
          <rect
            x="24"
            y="36"
            width="84"
            height="34"
            rx="5"
            style={{ fill: 'var(--inv-primary)', stroke: 'var(--inv-accent)', strokeWidth: 1.8 }}
          />
          <rect
            x="28"
            y="40"
            width="76"
            height="26"
            rx="3"
            style={{ fill: 'none', stroke: 'var(--st-card)', strokeWidth: 1, strokeDasharray: '2 2.5', opacity: 0.65 }}
          />
          <text
            x="66"
            y="59"
            textAnchor="middle"
            style={{
              fill: 'var(--st-card)',
              fontFamily: 'var(--inv-font-ui)',
              fontSize: '20px',
              fontWeight: 700,
              letterSpacing: '0.18em',
            }}
          >
            ONE
          </text>
          <text
            x="66"
            y="90"
            textAnchor="middle"
            style={{
              fill: 'var(--inv-primary)',
              fontFamily: 'var(--inv-font-ui)',
              fontSize: '9px',
              fontWeight: 600,
              letterSpacing: '0.26em',
            }}
          >
            FIRST BIRTHDAY
          </text>
        </svg>
      );

    case 'cake-candle':
      return (
        <svg className={cls} viewBox="0 0 120 112" aria-hidden="true" data-badge="cake-candle">
          {/* halo */}
          <circle cx="60" cy="60" r="40" style={{ fill: 'var(--inv-secondary)', opacity: 0.6 }} />
          {/* flame */}
          <path
            d="M60 12 C 66 20, 67 27, 60 30 C 53 27, 54 20, 60 12 Z"
            style={{ fill: 'var(--inv-accent)' }}
          />
          <path
            d="M60 19 C 63 23, 63 27, 60 28.5 C 57 27, 57 23, 60 19 Z"
            style={{ fill: 'var(--st-card)', opacity: 0.9 }}
          />
          {/* candle */}
          <rect x="56" y="30" width="8" height="17" rx="2" style={{ fill: 'var(--inv-primary)' }} />
          <path d="M56 35 l8 3 M56 41 l8 3" style={{ stroke: 'var(--st-card)', strokeWidth: 1.4, opacity: 0.7 }} />
          {/* top tier */}
          <rect x="38" y="47" width="44" height="20" rx="5" style={{ fill: 'var(--st-card)', stroke: 'var(--inv-primary)', strokeWidth: 1.6 }} />
          {/* icing drips */}
          <path
            d="M38 51 Q43 60 48 53 Q54 61 60 54 Q66 61 72 53 Q77 60 82 51 L82 49 Q82 47 78 47 L42 47 Q38 47 38 49 Z"
            style={{ fill: 'var(--inv-primary)', opacity: 0.85 }}
          />
          {/* bottom tier */}
          <rect x="26" y="67" width="68" height="25" rx="6" style={{ fill: 'var(--inv-secondary)', stroke: 'var(--inv-primary)', strokeWidth: 1.6 }} />
          {/* frosting scallops */}
          <path
            d="M26 71 Q32 79 38 72 Q45 80 52 72 Q60 81 68 72 Q75 80 82 72 Q88 79 94 71 L94 69 Q94 67 90 67 L30 67 Q26 67 26 69 Z"
            style={{ fill: 'var(--inv-accent)', opacity: 0.78 }}
          />
          {/* tiny pearls */}
          {[36, 48, 60, 72, 84].map((x) => (
            <circle key={x} cx={x} cy="85" r="2.2" style={{ fill: 'var(--inv-primary)', opacity: 0.65 }} />
          ))}
          {/* cake stand */}
          <rect x="18" y="92" width="84" height="5" rx="2.5" style={{ fill: 'var(--inv-accent)' }} />
          <path d="M51 97 h18 l4 8 h-26 Z" style={{ fill: 'var(--inv-accent)', opacity: 0.85 }} />
        </svg>
      );

    case 'teddy-one':
      return (
        <svg className={cls} viewBox="0 0 124 112" aria-hidden="true" data-badge="teddy-one">
          {/* halo */}
          <circle cx="62" cy="60" r="40" style={{ fill: 'var(--inv-secondary)', opacity: 0.65 }} />
          {/* balloon string + "1" balloon */}
          <path d="M90 52 Q84 72 74 79" style={{ fill: 'none', stroke: 'var(--inv-accent)', strokeWidth: 1.4 }} />
          <ellipse cx="92" cy="36" rx="16" ry="19" style={{ fill: 'var(--inv-primary)', opacity: 0.88 }} />
          <ellipse cx="86" cy="29" rx="3.2" ry="5.5" transform="rotate(20 86 29)" style={{ fill: 'var(--st-card)', opacity: 0.45 }} />
          <text
            x="92"
            y="43"
            textAnchor="middle"
            style={{ fill: 'var(--st-card)', fontFamily: 'var(--inv-font-ui)', fontSize: '20px', fontWeight: 700 }}
          >
            1
          </text>
          {/* teddy ears */}
          <circle cx="34" cy="40" r="10" style={{ fill: 'var(--inv-accent)', stroke: 'var(--inv-primary)', strokeWidth: 1.3 }} />
          <circle cx="34" cy="40" r="5.5" style={{ fill: 'var(--inv-secondary)' }} />
          <circle cx="66" cy="40" r="10" style={{ fill: 'var(--inv-accent)', stroke: 'var(--inv-primary)', strokeWidth: 1.3 }} />
          <circle cx="66" cy="40" r="5.5" style={{ fill: 'var(--inv-secondary)' }} />
          {/* body */}
          <ellipse cx="50" cy="84" rx="22" ry="18" style={{ fill: 'var(--inv-accent)', stroke: 'var(--inv-primary)', strokeWidth: 1.3 }} />
          <ellipse cx="50" cy="85" rx="12" ry="10.5" style={{ fill: 'var(--inv-secondary)' }} />
          {/* head */}
          <circle cx="50" cy="56" r="20" style={{ fill: 'var(--inv-accent)', stroke: 'var(--inv-primary)', strokeWidth: 1.3 }} />
          {/* muzzle */}
          <ellipse cx="50" cy="61" rx="8.5" ry="6.5" style={{ fill: 'var(--inv-secondary)' }} />
          <ellipse cx="50" cy="58.5" rx="2.8" ry="2" style={{ fill: 'var(--inv-primary)' }} />
          <path d="M50 60.5 v2.2 M46 63.5 Q50 66.5 54 63.5" style={{ fill: 'none', stroke: 'var(--inv-primary)', strokeWidth: 1.3, strokeLinecap: 'round' }} />
          {/* eyes */}
          <circle cx="43" cy="52" r="2.2" style={{ fill: 'var(--inv-primary)' }} />
          <circle cx="57" cy="52" r="2.2" style={{ fill: 'var(--inv-primary)' }} />
          {/* little bow */}
          <path d="M50 74 l-6.5 -3.5 v7 Z M50 74 l6.5 -3.5 v7 Z" style={{ fill: 'var(--inv-primary)' }} />
          <circle cx="50" cy="74" r="2" style={{ fill: 'var(--st-card)' }} />
        </svg>
      );

    case 'rainbow-clouds':
      return (
        <svg className={cls} viewBox="0 0 132 100" aria-hidden="true" data-badge="rainbow-clouds">
          {/* rainbow arcs */}
          <path d="M22 72 A44 44 0 0 1 110 72" style={{ fill: 'none', stroke: 'var(--inv-primary)', strokeWidth: 8, opacity: 0.85, strokeLinecap: 'round' }} />
          <path d="M32 72 A34 34 0 0 1 100 72" style={{ fill: 'none', stroke: 'var(--inv-accent)', strokeWidth: 8, opacity: 0.88, strokeLinecap: 'round' }} />
          <path d="M42 72 A24 24 0 0 1 90 72" style={{ fill: 'none', stroke: 'var(--inv-secondary)', strokeWidth: 8, strokeLinecap: 'round' }} />
          {/* sparkles */}
          <path d="M66 10 l1.8 4.2 4.2 1.8 -4.2 1.8 -1.8 4.2 -1.8 -4.2 -4.2 -1.8 4.2 -1.8 Z" style={{ fill: 'var(--inv-accent)' }} />
          <circle cx="24" cy="24" r="2.4" style={{ fill: 'var(--inv-primary)', opacity: 0.55 }} />
          <circle cx="108" cy="24" r="2.4" style={{ fill: 'var(--inv-accent)', opacity: 0.7 }} />
          {/* left & right clouds */}
          <g style={{ fill: 'var(--st-card)', stroke: 'var(--inv-accent)', strokeWidth: 1.3 }}>
            <path d="M12 80 h26 a8 8 0 0 0 0 -16 a11 11 0 0 0 -19 -4 a8.5 8.5 0 0 0 -7 20 Z" />
            <path d="M92 80 h28 a8.5 8.5 0 0 0 -1 -17 a11 11 0 0 0 -19 -3 a8 8 0 0 0 -8 20 Z" />
          </g>
          {/* "1" in the arch */}
          <text
            x="66"
            y="72"
            textAnchor="middle"
            style={{ fill: 'var(--inv-primary)', fontFamily: 'var(--inv-font-ui)', fontSize: '26px', fontWeight: 700 }}
          >
            1
          </text>
        </svg>
      );
  }
}

function SingleAccent({ kind }: { kind: CardAccent }) {
  switch (kind) {
    case 'bunting':
      return (
        <svg className="sc-accent sc-accent--bunting" viewBox="0 0 280 54" preserveAspectRatio="xMidYMin meet" aria-hidden="true">
          <path d="M-4 6 Q140 42 284 6" style={{ fill: 'none', stroke: 'var(--inv-accent)', strokeWidth: 1.4, opacity: 0.75 }} />
          {[
            [18, 12, 16, 'var(--inv-primary)', 0.78],
            [48, 19, 10, 'var(--inv-secondary)', 0.95],
            [78, 24, 6, 'var(--inv-accent)', 0.85],
            [109, 27, 2, 'var(--inv-primary)', 0.65],
            [140, 28, 0, 'var(--inv-accent)', 0.9],
            [171, 27, -2, 'var(--inv-primary)', 0.65],
            [202, 24, -6, 'var(--inv-accent)', 0.85],
            [232, 19, -10, 'var(--inv-secondary)', 0.95],
            [262, 12, -16, 'var(--inv-primary)', 0.78],
          ].map(([x, y, rot, fill, op], i) => (
            <polygon
              key={i}
              points="-12,-2 12,-2 0,20"
              transform={`translate(${x} ${y}) rotate(${rot})`}
              style={{ fill: fill as string, opacity: op as number }}
            />
          ))}
        </svg>
      );

    case 'balloons':
      return (
        <svg className="sc-accent sc-accent--balloons" viewBox="0 0 280 392" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {/* left cluster */}
          <g style={{ fill: 'none', stroke: 'var(--inv-accent)', strokeWidth: 0.9, opacity: 0.6 }}>
            <path d="M22 104 Q30 148 16 196" />
            <path d="M40 84 Q42 132 22 184" />
            {/* right cluster */}
            <path d="M258 122 Q248 164 264 214" />
            <path d="M238 98 Q236 146 256 198" />
          </g>
          <g>
            <ellipse cx="22" cy="84" rx="16" ry="20" style={{ fill: 'var(--inv-secondary)', opacity: 0.95, stroke: 'var(--inv-accent)', strokeWidth: 0.9 }} />
            <ellipse cx="40" cy="64" rx="14" ry="18" style={{ fill: 'var(--inv-primary)', opacity: 0.7 }} />
            <ellipse cx="16" cy="76" rx="3" ry="5" transform="rotate(20 16 76)" style={{ fill: 'var(--st-card)', opacity: 0.55 }} />
            <ellipse cx="258" cy="102" rx="16" ry="20" style={{ fill: 'var(--inv-accent)', opacity: 0.78 }} />
            <ellipse cx="238" cy="78" rx="13" ry="17" style={{ fill: 'var(--inv-secondary)', opacity: 0.95, stroke: 'var(--inv-primary)', strokeWidth: 0.8 }} />
            <ellipse cx="252" cy="94" rx="2.8" ry="4.5" transform="rotate(18 252 94)" style={{ fill: 'var(--st-card)', opacity: 0.5 }} />
          </g>
        </svg>
      );

    case 'confetti-burst':
      return (
        <svg className="sc-accent sc-accent--confetti" viewBox="0 0 280 392" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {[
            [26, 40, 28, 'var(--inv-accent)'],
            [56, 26, -20, 'var(--inv-primary)'],
            [222, 34, 42, 'var(--inv-accent)'],
            [250, 56, -32, 'var(--inv-primary)'],
            [24, 152, 62, 'var(--inv-primary)'],
            [258, 178, -50, 'var(--inv-accent)'],
            [30, 322, -28, 'var(--inv-accent)'],
            [248, 336, 36, 'var(--inv-primary)'],
            [70, 364, 14, 'var(--inv-secondary)'],
            [212, 362, -18, 'var(--inv-accent)'],
          ].map(([x, y, a, c], i) => (
            <rect
              key={i}
              x="-5"
              y="-2"
              width="10"
              height="4"
              rx="2"
              transform={`translate(${x} ${y}) rotate(${a})`}
              style={{ fill: c as string, opacity: 0.65 }}
            />
          ))}
          {[
            [38, 86, 3.2, 'var(--inv-primary)'],
            [242, 92, 3, 'var(--inv-accent)'],
            [20, 240, 2.8, 'var(--inv-accent)'],
            [260, 260, 3.2, 'var(--inv-primary)'],
            [44, 352, 2.8, 'var(--inv-primary)'],
            [236, 304, 2.6, 'var(--inv-accent)'],
          ].map(([x, y, r, c], i) => (
            <circle key={i} cx={x as number} cy={y as number} r={r as number} style={{ fill: c as string, opacity: 0.55 }} />
          ))}
          <path
            d="M232 22 l1.6 3.8 3.8 1.6 -3.8 1.6 -1.6 3.8 -1.6 -3.8 -3.8 -1.6 3.8 -1.6 Z M46 284 l1.4 3.4 3.4 1.4 -3.4 1.4 -1.4 3.4 -1.4 -3.4 -3.4 -1.4 3.4 -1.4 Z"
            style={{ fill: 'var(--inv-accent)', opacity: 0.85 }}
          />
        </svg>
      );

    case 'floral-garland':
      return (
        <svg className="sc-accent sc-accent--garland" viewBox="0 0 280 392" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {/* bottom garland */}
          <g transform="translate(140 364)">
            <ellipse cx="-68" cy="2" rx="14" ry="5.5" transform="rotate(-18 -68 2)" style={{ fill: 'var(--inv-accent)', opacity: 0.45 }} />
            <ellipse cx="-38" cy="6" rx="12" ry="5" transform="rotate(-10 -38 6)" style={{ fill: 'var(--inv-accent)', opacity: 0.55 }} />
            <ellipse cx="68" cy="2" rx="14" ry="5.5" transform="rotate(18 68 2)" style={{ fill: 'var(--inv-accent)', opacity: 0.45 }} />
            <ellipse cx="38" cy="6" rx="12" ry="5" transform="rotate(10 38 6)" style={{ fill: 'var(--inv-accent)', opacity: 0.55 }} />
            {[
              [-52, 4, 9],
              [52, 4, 9],
              [-22, 8, 10],
              [22, 8, 10],
              [0, 6, 12],
            ].map(([cx, cy, r], i) => (
              <g key={i} transform={`translate(${cx} ${cy})`}>
                {[0, 72, 144, 216, 288].map((deg) => (
                  <ellipse
                    key={deg}
                    cx="0"
                    cy={-r! * 0.55}
                    rx={r! * 0.42}
                    ry={r! * 0.52}
                    transform={`rotate(${deg})`}
                    style={{
                      fill: i % 2 === 0 ? 'var(--inv-primary)' : 'var(--inv-secondary)',
                      opacity: i % 2 === 0 ? 0.55 : 0.92,
                    }}
                  />
                ))}
                <circle r={r! * 0.25} style={{ fill: 'var(--inv-accent)' }} />
              </g>
            ))}
          </g>
        </svg>
      );

    case 'butterflies':
      return (
        <svg className="sc-accent sc-accent--butterflies" viewBox="0 0 280 392" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {[
            [42, 68, -22, 0.95],
            [236, 94, 24, 0.85],
            [36, 306, 18, 0.72],
            [238, 326, -16, 0.9],
          ].map(([x, y, rot, s], i) => (
            <g key={i} transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
              <ellipse cx="-8" cy="-4" rx="8" ry="6" transform="rotate(-24 -8 -4)" style={{ fill: 'var(--inv-primary)', opacity: 0.42 }} />
              <ellipse cx="8" cy="-4" rx="8" ry="6" transform="rotate(24 8 -4)" style={{ fill: 'var(--inv-primary)', opacity: 0.42 }} />
              <ellipse cx="-6" cy="5" rx="5.5" ry="4.5" transform="rotate(22 -6 5)" style={{ fill: 'var(--inv-accent)', opacity: 0.65 }} />
              <ellipse cx="6" cy="5" rx="5.5" ry="4.5" transform="rotate(-22 6 5)" style={{ fill: 'var(--inv-accent)', opacity: 0.65 }} />
              <line x1="0" y1="-6" x2="0" y2="8" style={{ stroke: 'var(--inv-primary)', strokeWidth: 1.2, strokeLinecap: 'round' }} />
            </g>
          ))}
        </svg>
      );

    case 'stars-moon':
      return (
        <svg className="sc-accent sc-accent--stars" viewBox="0 0 280 392" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <path
            d="M238 42 A18 18 0 1 0 248 72 A14 14 0 1 1 238 42 Z"
            style={{ fill: 'var(--inv-accent)', opacity: 0.8 }}
          />
          {[
            [40, 56, 7],
            [228, 336, 6],
            [42, 334, 8],
            [252, 168, 5],
            [26, 206, 5],
          ].map(([x, y, r], i) => (
            <path
              key={i}
              transform={`translate(${x} ${y})`}
              d={`M0 ${-r!} L${r! * 0.25} ${-r! * 0.25} L${r!} 0 L${r! * 0.25} ${r! * 0.25} L0 ${r!} L${-r! * 0.25} ${r! * 0.25} L${-r!} 0 L${-r! * 0.25} ${-r! * 0.25} Z`}
              style={{ fill: i % 2 ? 'var(--inv-primary)' : 'var(--inv-accent)', opacity: 0.72 }}
            />
          ))}
        </svg>
      );

    case 'clouds-bows':
      return (
        <svg className="sc-accent sc-accent--clouds" viewBox="0 0 280 392" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <g style={{ fill: 'var(--inv-secondary)', opacity: 0.78 }}>
            <path d="M12 362 h58 a11 11 0 0 0 -1 -22 a16 16 0 0 0 -29 -6 a12 12 0 0 0 -18 4 a11 11 0 0 0 -10 24 Z" />
            <path d="M210 364 h58 a11 11 0 0 0 -1 -22 a15 15 0 0 0 -27 -5 a12 12 0 0 0 -18 4 a11 11 0 0 0 -12 23 Z" />
          </g>
          {[
            [40, 48],
            [240, 48],
          ].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <ellipse cx="-9" cy="0" rx="8" ry="5" transform="rotate(-14 -9 0)" style={{ fill: 'none', stroke: 'var(--inv-primary)', strokeWidth: 1.5, opacity: 0.6 }} />
              <ellipse cx="9" cy="0" rx="8" ry="5" transform="rotate(14 9 0)" style={{ fill: 'none', stroke: 'var(--inv-primary)', strokeWidth: 1.5, opacity: 0.6 }} />
              <path d="M-2 2 L-7 13 M2 2 L7 13" style={{ fill: 'none', stroke: 'var(--inv-primary)', strokeWidth: 1.4, strokeLinecap: 'round', opacity: 0.6 }} />
              <circle r="2.8" style={{ fill: 'var(--inv-accent)' }} />
            </g>
          ))}
        </svg>
      );

    case 'hearts':
      return (
        <svg className="sc-accent sc-accent--hearts" viewBox="0 0 280 392" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {[
            [36, 54, 1, -18, 'var(--inv-primary)', 0.45],
            [244, 66, 0.9, 20, 'var(--inv-accent)', 0.55],
            [28, 224, 0.72, -10, 'var(--inv-accent)', 0.48],
            [252, 232, 0.78, 12, 'var(--inv-primary)', 0.42],
            [44, 344, 0.95, 16, 'var(--inv-primary)', 0.48],
            [236, 338, 0.85, -14, 'var(--inv-accent)', 0.52],
          ].map(([x, y, s, rot, fill, op], i) => (
            <path
              key={i}
              transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}
              d="M0 9 C -10 2, -12 -6, -6 -9 C -2 -11, 0 -8, 0 -5 C 0 -8, 2 -11, 6 -9 C 12 -6, 10 2, 0 9 Z"
              style={{ fill: fill as string, opacity: op as number }}
            />
          ))}
        </svg>
      );
  }
}

export function CardAccentLayer({ accents }: { accents: CardAccent[] }) {
  if (!accents.length) return null;
  return (
    <div className="sc-card__accents" aria-hidden="true">
      {accents.map((a) => (
        <SingleAccent key={a} kind={a} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page 2 scattered margin decor (clouds, stars, balloons, florals, confetti, butterflies)
// ---------------------------------------------------------------------------
type ResolvedPageDecor = Exclude<PageDecor, 'auto'>;

function resolvePageDecor(
  kind: PageDecor,
  ornament: OrnamentKey,
  accents: CardAccent[],
  occasion?: 'birthdays' | 'weddings' | 'family' | 'corporate',
): ResolvedPageDecor {
  if (kind !== 'auto') return kind;
  if (occasion === 'corporate') return 'none';
  if (accents.includes('clouds-bows') || ornament === 'clouds') return 'clouds';
  if (accents.includes('stars-moon') || ornament === 'stars') return 'stars';
  if (accents.includes('balloons')) return 'balloons';
  if (accents.includes('floral-garland') || ornament === 'floral') return 'florals';
  if (accents.includes('butterflies')) return 'butterflies';
  if (accents.includes('confetti-burst') || ornament === 'confetti') return 'confetti';
  if (ornament === 'crown') return 'clouds';
  if (occasion === 'weddings') {
    return ornament === 'none' || ornament === 'grid' || ornament === 'hairline' || ornament === 'deco'
      ? 'none'
      : 'florals';
  }
  if (occasion === 'family') {
    if (ornament === 'leaf' || ornament === 'twine' || ornament === 'monstera') return 'florals';
    if (ornament === 'capiz') return 'stars';
    return 'none';
  }
  return 'none';
}

const MARGIN_SLOTS: { side: 'l' | 'r'; top: number; scale: number; rot: number }[] = [
  { side: 'l', top: 4, scale: 1.0, rot: -6 },
  { side: 'r', top: 9, scale: 0.85, rot: 8 },
  { side: 'l', top: 24, scale: 0.78, rot: 5 },
  { side: 'r', top: 31, scale: 1.05, rot: -4 },
  { side: 'l', top: 46, scale: 0.92, rot: -8 },
  { side: 'r', top: 53, scale: 0.8, rot: 6 },
  { side: 'l', top: 69, scale: 0.86, rot: 4 },
  { side: 'r', top: 76, scale: 0.96, rot: -5 },
  { side: 'l', top: 89, scale: 0.75, rot: -4 },
  { side: 'r', top: 93, scale: 0.82, rot: 7 },
];

function MarginMotif({ kind }: { kind: Exclude<ResolvedPageDecor, 'none'> }) {
  switch (kind) {
    case 'clouds':
      return (
        <svg viewBox="0 0 96 52" aria-hidden="true">
          <path
            d="M14 42 h68 a13 13 0 0 0 -1 -26 a18 18 0 0 0 -32 -7 a13 13 0 0 0 -22 5 a14 14 0 0 0 -13 28 Z"
            style={{ fill: 'var(--inv-secondary)', stroke: 'var(--inv-accent)', strokeWidth: 1.1, opacity: 0.9 }}
          />
          <circle cx="80" cy="10" r="2.2" style={{ fill: 'var(--inv-accent)', opacity: 0.65 }} />
        </svg>
      );
    case 'stars':
      return (
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <path
            d="M28 8 L32 22 L46 26 L32 30 L28 44 L24 30 L10 26 L24 22 Z"
            style={{ fill: 'var(--inv-accent)', opacity: 0.78 }}
          />
          <path
            d="M48 36 L50 43 L57 45 L50 47 L48 54 L46 47 L39 45 L46 43 Z"
            style={{ fill: 'var(--inv-primary)', opacity: 0.55 }}
          />
          <circle cx="14" cy="48" r="2.5" style={{ fill: 'var(--inv-accent)', opacity: 0.65 }} />
        </svg>
      );
    case 'balloons':
      return (
        <svg viewBox="0 0 64 92" aria-hidden="true">
          <path d="M32 48 Q26 68 34 88" style={{ fill: 'none', stroke: 'var(--inv-accent)', strokeWidth: 1.2, opacity: 0.7 }} />
          <ellipse
            cx="32"
            cy="28"
            rx="18"
            ry="22"
            style={{ fill: 'var(--inv-secondary)', stroke: 'var(--inv-primary)', strokeWidth: 1.1, opacity: 0.92 }}
          />
          <ellipse cx="25" cy="20" rx="3.2" ry="5.8" transform="rotate(20 25 20)" style={{ fill: 'var(--st-card)', opacity: 0.65 }} />
        </svg>
      );
    case 'florals':
      return (
        <svg viewBox="0 0 72 72" aria-hidden="true">
          <ellipse cx="18" cy="46" rx="12" ry="5" transform="rotate(-32 18 46)" style={{ fill: 'var(--inv-accent)', opacity: 0.48 }} />
          <ellipse cx="52" cy="46" rx="12" ry="5" transform="rotate(32 52 46)" style={{ fill: 'var(--inv-accent)', opacity: 0.48 }} />
          <g transform="translate(36 34)">
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx="0"
                cy="-10"
                rx="7"
                ry="9.5"
                transform={`rotate(${deg})`}
                style={{ fill: 'var(--inv-secondary)', stroke: 'var(--inv-primary)', strokeWidth: 0.8, opacity: 0.9 }}
              />
            ))}
            <circle r="5" style={{ fill: 'var(--inv-accent)' }} />
          </g>
        </svg>
      );
    case 'confetti':
      return (
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <rect x="8" y="14" width="12" height="5" rx="2.5" transform="rotate(24 14 16)" style={{ fill: 'var(--inv-primary)', opacity: 0.55 }} />
          <rect x="38" y="34" width="12" height="5" rx="2.5" transform="rotate(-32 44 36)" style={{ fill: 'var(--inv-accent)', opacity: 0.72 }} />
          <circle cx="42" cy="14" r="3.5" style={{ fill: 'var(--inv-secondary)', stroke: 'var(--inv-primary)', strokeWidth: 0.8 }} />
          <circle cx="16" cy="46" r="3.2" style={{ fill: 'var(--inv-accent)', opacity: 0.6 }} />
          <path d="M26 24 l1.8 4 4 1.8 -4 1.8 -1.8 4 -1.8 -4 -4 -1.8 4 -1.8 Z" style={{ fill: 'var(--inv-accent)', opacity: 0.8 }} />
        </svg>
      );
    case 'butterflies':
      return (
        <svg viewBox="0 0 64 52" aria-hidden="true">
          <ellipse cx="22" cy="20" rx="11" ry="8" transform="rotate(-24 22 20)" style={{ fill: 'var(--inv-primary)', opacity: 0.45 }} />
          <ellipse cx="42" cy="20" rx="11" ry="8" transform="rotate(24 42 20)" style={{ fill: 'var(--inv-primary)', opacity: 0.45 }} />
          <ellipse cx="24" cy="34" rx="8" ry="6" transform="rotate(22 24 34)" style={{ fill: 'var(--inv-accent)', opacity: 0.68 }} />
          <ellipse cx="40" cy="34" rx="8" ry="6" transform="rotate(-22 40 34)" style={{ fill: 'var(--inv-accent)', opacity: 0.68 }} />
          <line x1="32" y1="12" x2="32" y2="38" style={{ stroke: 'var(--inv-primary)', strokeWidth: 1.4, strokeLinecap: 'round' }} />
        </svg>
      );
  }
}

export function PageMarginDecor({
  kind,
  fallbackOrnament,
  fallbackAccents,
  occasion,
}: {
  kind: PageDecor;
  fallbackOrnament: OrnamentKey;
  fallbackAccents: CardAccent[];
  occasion?: 'birthdays' | 'weddings' | 'family' | 'corporate';
}) {
  const resolved = resolvePageDecor(kind, fallbackOrnament, fallbackAccents, occasion);
  if (resolved === 'none') return null;
  return (
    <div className="sc-page-decor" data-decor={resolved} data-testid="page-margin-decor" aria-hidden="true">
      {MARGIN_SLOTS.map((slot, i) => (
        <span
          key={i}
          className={`sc-page-decor__item sc-page-decor__item--${slot.side}`}
          style={{
            top: `${slot.top}%`,
            transform: `scale(${slot.scale}) rotate(${slot.rot}deg)`,
          }}
        >
          <MarginMotif kind={resolved} />
        </span>
      ))}
    </div>
  );
}
