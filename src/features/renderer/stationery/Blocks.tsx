import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, CalendarPlus, MapPin, Navigation, X } from 'lucide-react';
import { formatEventDate } from '@/lib/time';
import { googleMapsEmbedUrl, hasMapTarget } from '@/lib/links';
import { useRenderer } from '../context';
import { locationText, mapTarget, str } from '../helpers';
import { CalendarButtons, Directions } from '../sections/Event';
import { EmptySection, SectionShell, type SectionProps } from '../sections/shared';

/**
 * Event-page blocks for the stationery layout (Google Sans chrome under the
 * card): a combined Details block, the RSVP sheet/panel and the sticky
 * bottom bar. Everything else reuses the regular section components.
 */

const DEFAULT_DETAILS_TITLES = ['', 'when', 'event details', 'details', 'when & where', 'the details'];
function detailsTitle(title: string | null): string {
  const t = (title ?? '').trim();
  return DEFAULT_DETAILS_TITLES.includes(t.toLowerCase()) ? 'Details' : t;
}

/** Date/time + location + small map + directions (replaces event_details, venue and map). */
export function DetailsBlock({ section, content }: SectionProps) {
  const { model, decorative } = useRenderer();
  const e = model.event;
  const target = mapTarget(e);
  const name = str(e.venue_name);
  const address = str(e.address);
  const hasPlace = !!(name || address || hasMapTarget(target));
  if (!e.start_at && !hasPlace)
    return <EmptySection section={section} hint="Set the date, time and venue in Event info." />;
  const f = e.start_at ? formatEventDate(e.start_at, e.end_at, e.time_zone) : null;
  const note = str(content.note);
  const instructions = str(e.instructions);
  return (
    <SectionShell section={{ ...section, title: detailsTitle(section.title) }} className="sc-details">
      <ul className="sc-facts">
        {f ? (
          <li className="sc-fact">
            <CalendarDays className="sc-fact__ico" aria-hidden="true" />
            <div>
              <p className="sc-fact__main">{f.date}</p>
              <p className="sc-fact__sub">
                {f.time}
                {content.showTimeZone !== false && f.tzLabel ? ` (${f.tzLabel})` : ''}
              </p>
            </div>
          </li>
        ) : null}
        {hasPlace ? (
          <li className="sc-fact sc-fact--place">
            <MapPin className="sc-fact__ico" aria-hidden="true" />
            <div className="sc-fact__grow">
              {name ? <p className="sc-fact__main">{name}</p> : null}
              {address ? <p className="sc-fact__sub">{address}</p> : null}
            </div>
            {hasMapTarget(target) && !decorative ? (
              <div className="sc-minimap">
                <iframe
                  src={googleMapsEmbedUrl(target)}
                  title={`Map of ${name || address || 'the venue'}`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            ) : null}
          </li>
        ) : null}
      </ul>
      {hasMapTarget(target) ? (
        <div className="sc-directions">
          <p className="sc-directions__label">
            <Navigation aria-hidden="true" /> Get directions
          </p>
          <Directions target={target} copyText={[name, address].filter(Boolean).join(', ')} />
        </div>
      ) : null}
      {note ? <p className="sc-note">{note}</p> : null}
      {instructions ? <p className="sc-note">{instructions}</p> : null}
    </SectionShell>
  );
}

/**
 * Holds the RSVP section. Wide screens: an inline panel. Phones: a bottom
 * sheet opened from the sticky bar or the teaser (the form stays mounted,
 * so a half-filled reply is never lost when the sheet closes).
 */
export function RsvpHolder({
  open,
  onOpen,
  onClose,
  deadline,
  children,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  deadline: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => {
      panelRef.current
        ?.querySelector<HTMLElement>('input, select, textarea, button:not(.sc-sheet__close)')
        ?.focus();
    }, 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      lastFocus.current?.focus?.();
    };
  }, [open, onClose]);

  return (
    <div className="sc-rsvp" id="rsvp" data-testid="rsvp-holder">
      <div className="sc-rsvp-teaser inv-block">
        <h2 className="inv-h2">Will you be there?</h2>
        <p className="sc-note">
          {deadline ? `Kindly reply by ${deadline}.` : 'Let the hosts know if you can come.'}
        </p>
        <button type="button" className="sc-btn sc-btn--primary" onClick={onOpen}>
          Reply now
        </button>
      </div>
      <div className="sc-sheet" data-open={open ? 'true' : 'false'}>
        <button
          type="button"
          className="sc-sheet__scrim"
          aria-label="Close"
          tabIndex={-1}
          onClick={onClose}
        />
        <div
          ref={panelRef}
          className="sc-sheet__panel"
          role={open ? 'dialog' : undefined}
          aria-modal={open ? 'true' : undefined}
          aria-labelledby={open ? titleId : undefined}
        >
          <div className="sc-sheet__head">
            <span className="sc-sheet__grip" aria-hidden="true" />
            <p id={titleId} className="sc-sheet__title">
              RSVP
            </p>
            <button type="button" className="sc-sheet__close" aria-label="Close RSVP" onClick={onClose}>
              <X aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

/** Sticky bottom bar: RSVP + Add to calendar. */
export function StickyBar({ showRsvp, onRsvp }: { showRsvp: boolean; onRsvp: () => void }) {
  const { model } = useRenderer();
  const [calOpen, setCalOpen] = useState(false);
  const popId = useId();
  const hasDate = !!model.event.start_at;
  if (!showRsvp && !hasDate) return null;
  return (
    <div className="sc-bar" data-testid="sticky-bar">
      {calOpen ? (
        <div className="sc-cal-pop" id={popId} role="group" aria-label="Add to calendar">
          <p className="sc-cal-pop__title">{locationText(model.event) || 'Save the date'}</p>
          <CalendarButtons model={model} />
        </div>
      ) : null}
      <div className="sc-bar__row" data-count={showRsvp && hasDate ? 2 : 1}>
        {showRsvp ? (
          <button type="button" className="sc-btn sc-btn--primary" onClick={onRsvp}>
            RSVP
          </button>
        ) : null}
        {hasDate ? (
          <button
            type="button"
            className="sc-btn sc-btn--outline"
            aria-expanded={calOpen}
            aria-controls={popId}
            onClick={() => setCalOpen((v) => !v)}
          >
            <CalendarPlus aria-hidden="true" /> Add to calendar
          </button>
        ) : null}
      </div>
    </div>
  );
}
