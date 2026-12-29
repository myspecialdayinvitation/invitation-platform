import { cn } from '@/lib/utils';
import { useEffect, useRef, useState } from 'react';
import { formatEventDate } from '@/lib/time';
import type { OpeningStyle } from '@/lib/catalog/theme';
import { useRenderer } from './context';
import { cropToStyle, readMeta } from '@/features/media/meta';
import { displayNames, initials, isHttpUrl, str } from './helpers';
import { Motif, Ornament } from './ornaments';

export type ClassicOpening = Exclude<OpeningStyle, 'none' | 'stationery'>;

const DURATION: Record<ClassicOpening, number> = {
  envelope: 1300,
  curtain: 1150,
  fade: 650,
};

/**
 * Tap-to-open cover (envelope / curtain / fade). Opening is a user gesture,
 * which is what lets music start on iOS / Android.
 */
export function OpeningScreen({
  styleKey,
  content,
  onOpenStart,
  onDone,
}: {
  styleKey: ClassicOpening;
  content: Record<string, unknown>;
  onOpenStart: () => void;
  onDone: () => void;
}) {
  const { model, mode, motion, ornament } = useRenderer();
  const [opening, setOpening] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const names = displayNames(model);
  const headline = str(content.headline) || names.text;
  const eyebrow = str(content.eyebrow);
  const tapHint = str(content.tapHint);
  const seal = str(content.seal).slice(0, 3) || initials(model);
  const photo = isHttpUrl(content.image) ? str(content.image) : '';
  const photoMeta = readMeta(content.imageMeta);
  const logo = isHttpUrl(content.logo) ? str(content.logo) : '';
  const logoNode = logo ? (
    <img className="inv-logo inv-open__logo" src={logo} alt="" decoding="async" />
  ) : null;
  const e = model.event;
  const date = e.start_at ? formatEventDate(e.start_at, e.end_at, e.time_zone).date : '';

  useEffect(() => {
    if (mode !== 'public') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mode]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const open = () => {
    if (opening) return;
    setOpening(true);
    onOpenStart();
    const ms =
      motion === 'none' ? 0 : motion === 'subtle' && styleKey === 'envelope' ? 1100 : DURATION[styleKey];
    timer.current = window.setTimeout(onDone, ms);
  };

  const label = `Open the invitation${headline ? `: ${headline}` : ''}`;

  return (
    <div
      className={cn('inv-open', `inv-open--${styleKey}`, opening && 'is-opening', photo && 'has-photo')}
      role="dialog"
      aria-modal="true"
      aria-label="Invitation cover"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) open();
      }}
    >
      {photo ? (
        <div className="inv-open__photo" aria-hidden="true">
          <img src={photo} alt="" decoding="async" style={cropToStyle(photoMeta)} />
        </div>
      ) : null}
      {styleKey === 'envelope' && (
        <>
          <div className="inv-open__head">
            {logoNode}
            {eyebrow && <p className="inv-open__eyebrow">{eyebrow}</p>}
            <p className="inv-open__title">{headline}</p>
          </div>
          <button
            ref={btnRef}
            data-testid="open-invitation"
            type="button"
            className={cn('inv-envelope', opening && 'is-open')}
            aria-label={label}
            onClick={open}
          >
            <span className="inv-env-body">
              <span className="inv-env-back" />
              <span className="inv-env-letter">
                <Motif kind={ornament === 'none' ? 'hairline' : ornament} />
              </span>
              <span className="inv-env-front" />
              <span className="inv-env-flap" />
              <span className="inv-seal">{seal}</span>
            </span>
          </button>
          {tapHint && (
            <p className="inv-open__hint" aria-hidden="true">
              {tapHint}
            </p>
          )}
        </>
      )}

      {styleKey === 'curtain' && (
        <>
          <span className="inv-curtain inv-curtain--l" aria-hidden="true" />
          <span className="inv-curtain inv-curtain--r" aria-hidden="true" />
          <button
            ref={btnRef}
            data-testid="open-invitation"
            type="button"
            className="inv-open__center"
            aria-label={label}
            onClick={open}
          >
            <span className="inv-open__medallion" aria-hidden="true">
              <span>{seal}</span>
            </span>
            {logoNode}
            {eyebrow && <span className="inv-open__eyebrow">{eyebrow}</span>}
            <span className="inv-open__title">{headline}</span>
            {date && <span className="inv-open__date">{date}</span>}
            {tapHint && <span className="inv-open__pill">{tapHint}</span>}
          </button>
        </>
      )}

      {styleKey === 'fade' && (
        <div className="inv-open__card">
          {logoNode ?? <Ornament kind={ornament} variant="crest" className="inv-open__crest" />}
          {eyebrow && <p className="inv-open__eyebrow">{eyebrow}</p>}
          <p className="inv-open__title">{headline}</p>
          {date && <p className="inv-open__date">{date}</p>}
          <button
            ref={btnRef}
            data-testid="open-invitation"
            type="button"
            className="inv-btn"
            aria-label={label}
            onClick={open}
          >
            <span>{tapHint && !/tap/i.test(tapHint) ? tapHint : 'Open invitation'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
