import { useMemo } from 'react';
import type { RenderModel } from '@/features/invitations/model';
import { resolveFonts } from '@/features/theme/model';
import { themeVars, useFontStylesheets } from '../themeVars';
import { CardFront } from './CardFront';
import './stationery.css';

/**
 * Small static thumbnail of an invitation's card front, optionally with the
 * open envelope + liner behind it (dashboard "Your events" cards, lists).
 *
 * STABLE API:
 *   <CardThumb model={renderModel} width={120} envelope />
 *
 * `model.sections` may be empty; the card is drawn from the theme + event
 * details (+ hero/cover content when present). Decorative only (aria-hidden).
 */
export function CardThumb({
  model,
  width = 120,
  envelope = true,
  className,
}: {
  model: RenderModel;
  width?: number;
  envelope?: boolean;
  className?: string;
}) {
  const fonts = useMemo(() => resolveFonts(model.theme), [model.theme]);
  useFontStylesheets(fonts.stylesheets);
  const { style } = useMemo(() => themeVars(model.theme, 'stationery'), [model.theme]);
  const cardW = envelope ? width * 0.62 : width;
  const height = envelope ? width * 1.02 : width * 1.4;
  return (
    <div
      aria-hidden="true"
      inert
      className={`sc-thumb${className ? ` ${className}` : ''}`}
      data-envelope={envelope ? 'true' : 'false'}
      style={{ ...style, background: 'transparent', width, height }}
      data-testid="card-thumb"
    >
      {envelope ? (
        <div className="sc-thumb__env">
          <div className="sc-thumb__flap" />
          <div className="sc-thumb__back" />
          <div className="sc-thumb__pocket" />
        </div>
      ) : null}
      <div className="sc-thumb__card" style={{ width: cardW, height: cardW * 1.4 }}>
        <CardFront model={model} />
      </div>
    </div>
  );
}
