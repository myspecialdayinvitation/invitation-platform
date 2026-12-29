import type { Stationery } from '@/lib/catalog/theme';
import { stampMotifSvg } from './patterns';

/**
 * The envelope, drawn with CSS shapes (all original artwork): back panel with
 * the patterned liner, the card slot, the front pocket, the top flap (liner on
 * its inside), a wax seal or sticker, and an optional postage stamp.
 * Geometry and animation live in stationery.css (driven by data-state on the
 * stage).
 */
export function Envelope({
  st,
  monogram,
  ink,
  accent,
  children,
}: {
  st: Stationery;
  monogram: string;
  ink: string;
  accent: string;
  /** the card (stays in the accessibility tree), placed between the back panel and the front pocket */
  children?: React.ReactNode;
}) {
  return (
    <div className="sc-env" data-seal={st.seal}>
      <div className="sc-env__back" aria-hidden="true">
        <div className="sc-env__liner" />
      </div>
      {children}
      <div className="sc-env__pocket" aria-hidden="true">
        {/* drawn as SVG (not clip-path): Chromium can drop a clip-path while the card animates beneath it */}
        <svg className="sc-env__folds" viewBox="0 0 100 62" preserveAspectRatio="none" aria-hidden="true">
          <polygon className="sc-env__pocket-fill" points="0,0 50,32.2 100,0 100,62 0,62" />
          <path d="M0 62 L42 31 M100 62 L58 31" />
        </svg>
      </div>
      <div className="sc-env__flap" aria-hidden="true">
        <div className="sc-env__flap-front" />
        <div className="sc-env__flap-back" />
      </div>
      {st.seal !== 'none' ? (
        <div className="sc-env__seal" data-style={st.seal} aria-hidden="true">
          <svg viewBox="0 0 60 60" aria-hidden="true">
            {st.seal === 'wax' ? (
              <>
                <path
                  className="sc-wax"
                  d="M30 2.5c4.2 0 6.6 3.4 10.4 4.6 4 1.3 8.3-.2 11 2.8 2.8 3-.1 7.3 1.3 11.1 1.3 3.7 5.3 6 4.8 10.1-.5 4-4.6 5.6-6 9.3-1.4 3.7.8 8.1-2.2 10.9-3 2.8-7.2.7-11 2.1-3.7 1.4-5.9 5.7-10 5.9-4.2.2-6.4-3.8-10.2-5.1-3.8-1.2-8.2.6-11.1-2.3-2.8-2.9-.6-7.2-2-10.9C3.5 37.3-.2 35.3.3 31.2c.5-4.1 4.4-5.8 5.6-9.6 1.2-3.8-1.2-8 1.6-11 2.9-3 7.2-1.5 11-2.9C22.3 6.3 25.8 2.5 30 2.5Z"
                />
                <circle className="sc-wax-ring" cx="30" cy="30" r="17" />
                <text className="sc-wax-text" x="30" y="30" textAnchor="middle" dominantBaseline="central">
                  {monogram}
                </text>
              </>
            ) : (
              <>
                <circle className="sc-sticker" cx="30" cy="30" r="26" />
                <circle className="sc-sticker-ring" cx="30" cy="30" r="21.5" />
                <text
                  className="sc-sticker-text"
                  x="30"
                  y="30"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {monogram}
                </text>
              </>
            )}
          </svg>
        </div>
      ) : null}
      {st.stamp ? (
        <div className="sc-env__stamp" aria-hidden="true">
          <svg viewBox="0 0 40 48" aria-hidden="true">
            <rect className="sc-stamp-paper" x="0" y="0" width="40" height="48" />
            <rect className="sc-stamp-inner" x="4" y="4" width="32" height="40" />
            <g dangerouslySetInnerHTML={{ __html: stampMotifSvg(st.stampMotif, ink, accent) }} />
          </svg>
          <svg className="sc-env__postmark" viewBox="0 0 80 40" aria-hidden="true">
            <circle cx="22" cy="20" r="14" />
            <path d="M40 12 q6 -4 12 0 t12 0 t12 0 M40 20 q6 -4 12 0 t12 0 t12 0 M40 28 q6 -4 12 0 t12 0 t12 0" />
          </svg>
        </div>
      ) : null}
    </div>
  );
}
