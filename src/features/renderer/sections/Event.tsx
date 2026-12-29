import { useState } from 'react';
import { readMeta } from '@/features/media/meta';
import { themeStationery } from '@/features/theme/model';
import { CalendarDays, CalendarPlus, Check, Clock, Copy, Download, MapPin, Navigation, Shirt } from 'lucide-react';
import { buildIcs, computeCountdown, formatEventDate, googleCalendarUrl } from '@/lib/time';
import {
  appleMapsUrl,
  googleDirectionsUrl,
  googleMapsEmbedUrl,
  hasMapTarget,
  publicInvitationUrl,
  wazeUrl,
  type MapTarget,
} from '@/lib/links';
import type { RenderModel } from '@/features/invitations/model';
import { useNow, useRenderer } from '../context';
import { calendarEvent, isHttpUrl, items, mapTarget, str } from '../helpers';
import { Ornament } from '../ornaments';
import { Btn, EmptySection, Img, Prose, SectionShell, type SectionProps } from './shared';

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------
function inviteUrl(model: RenderModel): string | undefined {
  try {
    return model.invitation.slug ? publicInvitationUrl(model.invitation.slug) : undefined;
  } catch {
    return undefined;
  }
}

function downloadIcs(model: RenderModel) {
  const ev = calendarEvent(model, inviteUrl(model));
  if (!ev) return;
  const ics = buildIcs(ev, `${model.invitation.id || model.invitation.slug}@myspecialday`);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${model.invitation.slug || 'invitation'}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function CalendarButtons({ model }: { model: RenderModel }) {
  const ev = calendarEvent(model, inviteUrl(model));
  if (!ev) return null;
  return (
    <div className="inv-btn-row">
      <Btn href={googleCalendarUrl(ev)} icon={<CalendarPlus aria-hidden="true" />}>
        Google Calendar
      </Btn>
      <Btn alt onClick={() => downloadIcs(model)} icon={<Download aria-hidden="true" />}>
        Apple / Outlook (.ics)
      </Btn>
    </div>
  );
}

export function EventDetailsSection({ section, content }: SectionProps) {
  const { model } = useRenderer();
  const e = model.event;
  if (!e.start_at)
    return <EmptySection section={section} hint="Set the date and start time in Event info." />;
  const f = formatEventDate(e.start_at, e.end_at, e.time_zone);
  const note = str(content.note);
  const instructions = str(e.instructions);
  return (
    <SectionShell section={section}>
      <dl className="inv-facts">
        <div className="inv-fact">
          <dt>
            <span className="inv-fact__ico" aria-hidden="true">
              <CalendarDays />
            </span>
            Date
          </dt>
          <dd>{f.date}</dd>
        </div>
        <div className="inv-fact">
          <dt>
            <span className="inv-fact__ico" aria-hidden="true">
              <Clock />
            </span>
            Time
          </dt>
          <dd>
            {f.time}
            {content.showTimeZone !== false && <small className="inv-tz"> {f.tzLabel}</small>}
          </dd>
        </div>
      </dl>
      {note && <Prose text={note} className="inv-muted inv-center" />}
      {instructions && <Prose text={instructions} className="inv-note" />}
      {content.showCalendarButtons !== false && <CalendarButtons model={model} />}
    </SectionShell>
  );
}

export function AddToCalendarSection({ section, content }: SectionProps) {
  const { model } = useRenderer();
  const e = model.event;
  if (!e.start_at)
    return <EmptySection section={section} hint="Set the date and start time in Event info." />;
  const f = formatEventDate(e.start_at, e.end_at, e.time_zone);
  const note = str(content.note);
  return (
    <SectionShell section={section} className="inv-center">
      <p className="inv-big-date">{f.date}</p>
      <p className="inv-muted">
        {f.time} <small>{f.tzLabel}</small>
      </p>
      {note && <p className="inv-muted">{note}</p>}
      <CalendarButtons model={model} />
    </SectionShell>
  );
}

// ---------------------------------------------------------------------------
// Countdown
// ---------------------------------------------------------------------------
export function CountdownSection({ section, content }: SectionProps) {
  const { model, fixedNow, mode } = useRenderer();
  const now = useNow(fixedNow);
  const e = model.event;
  const state = computeCountdown(e.start_at, e.end_at, now);
  if (state.phase === 'unscheduled') {
    if (mode !== 'preview') return null;
    return (
      <SectionShell section={section}>
        <p className="inv-empty" role="note" data-testid="countdown" data-phase="unscheduled">
          <strong>Countdown:</strong> appears once the event date is set in Event info.
        </p>
      </SectionShell>
    );
  }
  if (state.phase !== 'upcoming') {
    const msg = state.phase === 'live' ? str(content.liveMessage) : str(content.endedMessage);
    return (
      <SectionShell section={section} className="inv-center">
        <div
          className="sc-countdown-card"
          data-frame={model.theme.options.frame}
          data-shape={themeStationery(model.theme).cardShape}
        >
          <p className="inv-cd-done" data-testid="countdown" data-phase={state.phase}>
            {msg || (state.phase === 'live' ? 'Happening now!' : 'Thank you for celebrating with us!')}
          </p>
        </div>
      </SectionShell>
    );
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  const boxes: [string, string, string][] = [
    [String(state.days), state.days === 1 ? 'Day' : 'Days', 'days'],
    [pad(state.hours), 'Hours', 'hours'],
    [pad(state.minutes), 'Mins', 'minutes'],
  ];
  if (content.showSeconds !== false) boxes.push([pad(state.seconds), 'Secs', 'seconds']);
  const ornament = model.theme.options.ornament;
  return (
    <SectionShell section={section}>
      <div
        className="sc-countdown-card"
        data-frame={model.theme.options.frame}
        data-shape={themeStationery(model.theme).cardShape}
        data-testid="countdown-frame"
      >
        {ornament !== 'none' ? (
          <div className="sc-countdown-card__corners" aria-hidden="true">
            <Ornament kind={ornament} variant="corner" className="sc-corner sc-corner--tl" />
            <Ornament kind={ornament} variant="corner" className="sc-corner sc-corner--tr" />
          </div>
        ) : null}
        {ornament !== 'none' ? (
          <Ornament kind={ornament} variant="divider" className="sc-countdown-card__divider" />
        ) : null}
        <div
          className={`inv-countdown inv-countdown--${boxes.length}`}
          role="timer"
          aria-label={`${state.days} days, ${state.hours} hours and ${state.minutes} minutes to go`}
          data-testid="countdown"
          data-phase="upcoming"
        >
          {boxes.map(([n, l, unit]) => (
            <div className="inv-cd-box" key={unit}>
              <span className="inv-cd-num" data-unit={unit}>
                {n}
              </span>
              <span className="inv-cd-label">{l}</span>
            </div>
          ))}
        </div>
      </div>
    </SectionShell>
  );
}

// ---------------------------------------------------------------------------
// Venue / map
// ---------------------------------------------------------------------------
export function CopyAddressButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  if (!text.trim()) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked */
    }
  };
  return (
    <Btn alt onClick={() => void copy()} icon={copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}>
      {copied ? 'Copied!' : 'Copy address'}
    </Btn>
  );
}

export function Directions({ target, copyText }: { target: MapTarget; copyText?: string }) {
  return (
    <div className="inv-btn-row">
      <Btn href={googleDirectionsUrl(target)} icon={<MapPin aria-hidden="true" />}>
        Google Maps
      </Btn>
      <Btn alt href={appleMapsUrl(target)} icon={<Navigation aria-hidden="true" />}>
        Apple Maps
      </Btn>
      <Btn alt href={wazeUrl(target)} icon={<Navigation aria-hidden="true" />}>
        Waze
      </Btn>
      {copyText ? <CopyAddressButton text={copyText} /> : null}
    </div>
  );
}

function MapEmbed({ target, title }: { target: MapTarget; title: string }) {
  const { decorative } = useRenderer();
  if (decorative) return <div className="inv-map inv-map--ph" aria-hidden="true" />;
  return (
    <div className="inv-map">
      <iframe
        src={googleMapsEmbedUrl(target)}
        title={title}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
    </div>
  );
}

export function VenueSection({ section, content }: SectionProps) {
  const { model } = useRenderer();
  const e = model.event;
  const target = mapTarget(e);
  const name = str(e.venue_name);
  const address = str(e.address);
  if (!name && !address && !hasMapTarget(target))
    return <EmptySection section={section} hint="Add the venue and address in Event info." />;
  const note = str(content.note);
  const image = isHttpUrl(content.image) ? str(content.image) : '';
  return (
    <SectionShell section={section}>
      {image && (
        <Img
          className="inv-venue__img"
          src={image}
          meta={readMeta(content.imageMeta)}
          alt={name ? `Photo of ${name}` : 'Venue photo'}
          width={1200}
          height={750}
        />
      )}
      <div className="inv-address">
        {name && <strong>{name}</strong>}
        {address && <span>{address}</span>}
      </div>
      {note && <Prose text={note} className="inv-muted inv-center" />}
      {content.showMap !== false && hasMapTarget(target) && (
        <MapEmbed target={target} title={`Map of ${name || address || 'the venue'}`} />
      )}
      {content.showDirections !== false && hasMapTarget(target) && (
        <Directions target={target} copyText={[name, address].filter(Boolean).join(', ')} />
      )}
    </SectionShell>
  );
}

export function MapSection({ section, content }: SectionProps) {
  const { model } = useRenderer();
  const e = model.event;
  const target = mapTarget(e);
  if (!hasMapTarget(target))
    return <EmptySection section={section} hint="Add the venue, address or a map link in Event info." />;
  const name = str(e.venue_name);
  const address = str(e.address);
  return (
    <SectionShell section={section}>
      <MapEmbed target={target} title={`Map of ${name || 'the venue'}`} />
      {content.showDirections !== false && (
        <Directions target={target} copyText={[name, address].filter(Boolean).join(', ')} />
      )}
    </SectionShell>
  );
}

/** ceremony + reception */
export function PlaceSection({ section, content }: SectionProps) {
  const time = str(content.time);
  const venue = str(content.venueName);
  const address = str(content.address);
  const maps = isHttpUrl(content.mapsUrl) ? str(content.mapsUrl) : '';
  const note = str(content.note);
  if (!time && !venue && !address && !note)
    return <EmptySection section={section} hint="Add the time and place in the Content step." />;
  const target: MapTarget = { query: [venue, address].filter(Boolean).join(', ') };
  return (
    <SectionShell section={section} className="inv-center">
      {time && <p className="inv-big-date">{time}</p>}
      <div className="inv-address">
        {venue && <strong>{venue}</strong>}
        {address && <span>{address}</span>}
      </div>
      {note && <Prose text={note} className="inv-muted" />}
      {(maps || hasMapTarget(target)) && (
        <div className="inv-btn-row">
          <Btn alt href={maps || googleDirectionsUrl(target)} icon={<MapPin aria-hidden="true" />}>
            Open map
          </Btn>
        </div>
      )}
    </SectionShell>
  );
}

// ---------------------------------------------------------------------------
// Dress code
// ---------------------------------------------------------------------------
export function DressCodeSection({ section, content }: SectionProps) {
  const { model } = useRenderer();
  const dress = str(model.event.dress_code);
  const motif = str(model.event.motif);
  const note = str(content.note);
  const colors = items(content.colors).filter((c) => /^#[0-9a-f]{6}$/i.test(str(c.color)));
  if (!dress && !motif && !note && !colors.length)
    return <EmptySection section={section} hint="Add a dress code or motif in Event info." />;
  return (
    <SectionShell section={section} className="inv-center">
      {dress && (
        <p className="inv-dress">
          <Shirt aria-hidden="true" className="inv-inline-ico" />
          {dress}
        </p>
      )}
      {motif && (
        <p className="inv-muted">
          <span className="inv-label">Motif</span> {motif}
        </p>
      )}
      {note && <Prose text={note} className="inv-muted" />}
      {colors.length > 0 && (
        <ul className="inv-swatches" aria-label="Color palette">
          {colors.map((c, i) => (
            <li key={i}>
              <span className="inv-swatch" style={{ background: str(c.color) }} aria-hidden="true" />
              <span className="inv-swatch__label">{str(c.label) || str(c.color)}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}

// ---------------------------------------------------------------------------
// Program
// ---------------------------------------------------------------------------
export function ProgramSection({ section, content }: SectionProps) {
  const { model } = useRenderer();
  const list = model.program.filter((p) => str(p.title));
  if (!list.length) return <EmptySection section={section} hint="Add program items in the Content step." />;
  const intro = str(content.intro);
  const layout = content.layout === 'list' ? 'list' : 'timeline';
  return (
    <SectionShell section={section}>
      {intro && <Prose text={intro} className="inv-muted inv-center" />}
      <ol className={`inv-program inv-program--${layout}`}>
        {list.map((p) => (
          <li key={p.id} className="inv-program__item">
            <span className="inv-program__time">{str(p.time_label)}</span>
            <div className="inv-program__body">
              <h3 className="inv-h3">{p.title}</h3>
              {str(p.location) && (
                <p className="inv-program__loc">
                  <MapPin aria-hidden="true" className="inv-inline-ico" />
                  {str(p.location)}
                </p>
              )}
              {str(p.description) && <Prose text={str(p.description)} className="inv-muted" />}
              {isHttpUrl(p.image_url) && (
                <Img
                  className="inv-program__img"
                  src={str(p.image_url)}
                  alt={p.title}
                  width={800}
                  height={500}
                />
              )}
            </div>
          </li>
        ))}
      </ol>
    </SectionShell>
  );
}
