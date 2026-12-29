import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { themeStationery } from '@/features/theme/model';
import { useRenderer } from '../context';
import { initials, str } from '../helpers';
import { CardFront } from './CardFront';
import { cardText } from './cardText';
import { Envelope } from './Envelope';

export type StageState = 'sealed' | 'opening' | 'open';

/** Full open sequence; reduced motion skips straight to 'open'. */
export const OPEN_MS = 1250;

/**
 * Guest flow: textured backdrop -> sealed envelope ("Tap to open") -> the
 * flap lifts, the liner shows and the card slides out and settles on top.
 * Once open, the stage stays at the top of the page (card over the open
 * envelope) and the event page continues below.
 */
export function StationeryStage({
  initial,
  cover,
  onOpenStart,
  onOpened,
}: {
  initial: StageState;
  cover: Record<string, unknown>;
  onOpenStart: () => void;
  onOpened: () => void;
}) {
  const { model, motion, mode } = useRenderer();
  const [state, setState] = useState<StageState>(initial);
  const timer = useRef<number | undefined>(undefined);
  const st = themeStationery(model.theme);
  const t = cardText(model);
  const monogram = (str(cover.seal) || initials(model)).slice(0, 3);
  const hint = str(cover.tapHint);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const open = () => {
    if (state !== 'sealed') return;
    onOpenStart();
    if (motion === 'none') {
      setState('open');
      onOpened();
      return;
    }
    setState('opening');
    timer.current = window.setTimeout(() => {
      setState('open');
      onOpened();
    }, OPEN_MS);
  };

  return (
    <div
      className="sc-stage"
      data-state={state}
      data-backdrop={st.backdrop}
      data-testid="stationery-stage"
      data-mode={mode}
    >
      <div className="sc-scene">
        <Envelope
          st={st}
          monogram={monogram}
          ink={model.theme.palette.primary}
          accent={model.theme.palette.accent}
        >
          <div className="sc-slot">
            <CardFront model={model} className="sc-stage__card" />
          </div>
        </Envelope>
        {state === 'sealed' ? (
          <button
            type="button"
            className="sc-open-btn"
            data-testid="open-invitation"
            aria-label={`Open the invitation${t.names.text ? `: ${t.names.text}` : ''}`}
            onClick={open}
          />
        ) : null}
      </div>
      {state === 'sealed' ? (
        <p className="sc-hint" aria-hidden="true">
          <ArrowUp className="sc-hint__icon" />
          <span>{hint && !/^tap (the envelope )?to open$/i.test(hint) ? hint : 'Tap to open'}</span>
        </p>
      ) : null}
    </div>
  );
}
