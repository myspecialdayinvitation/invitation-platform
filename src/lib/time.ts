/**
 * Time-zone helpers built only on Intl (no dependencies).
 *
 * Event times are stored as UTC instants (timestamptz) plus the event's IANA
 * time zone. Admins type "wall clock" times in the EVENT's zone; guests see
 * the time in the event's zone too, regardless of where they are.
 */

export const DEFAULT_TIME_ZONE = 'Asia/Manila';

const dtfCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = dtfCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    dtfCache.set(timeZone, f);
  }
  return f;
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** All IANA zones the browser knows (falls back to a short list on old engines). */
export function listTimeZones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
  const zones = intl.supportedValuesOf?.('timeZone') ?? [
    'Asia/Manila',
    'Asia/Singapore',
    'Asia/Tokyo',
    'Asia/Dubai',
    'Australia/Sydney',
    'Europe/London',
    'Europe/Paris',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Pacific/Honolulu',
    'UTC',
  ];
  return zones.includes('UTC') ? zones : [...zones, 'UTC'];
}

interface WallParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function wallParts(instant: Date, timeZone: string): WallParts {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(timeZone).formatToParts(instant)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return {
    year: out.year ?? 1970,
    month: out.month ?? 1,
    day: out.day ?? 1,
    hour: (out.hour ?? 0) % 24,
    minute: out.minute ?? 0,
    second: out.second ?? 0,
  };
}

/** Offset of `timeZone` from UTC at `instant`, in minutes (Manila = +480). */
export function timeZoneOffsetMinutes(instant: Date, timeZone: string): number {
  const p = wallParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
}

const WALL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Converts a wall-clock time in `timeZone` ("2027-02-14T15:00") to a UTC Date.
 * DST-safe: for a time that does not exist (spring-forward gap) the result is
 * shifted forward by the gap, like most calendar apps; for an ambiguous time
 * (fall-back) the EARLIER instant is returned.
 */
export function zonedWallTimeToUtc(wall: string, timeZone: string): Date {
  const m = WALL_RE.exec(wall);
  if (!m) throw new Error(`Invalid date/time "${wall}"`);
  const [y, mo, d, h, mi, s] = m.slice(1).map((v) => Number(v ?? 0)) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const naive = Date.UTC(y, mo - 1, d, h, mi, s);
  // Two candidate offsets: the ones in effect 12h before and after the naive time.
  const offBefore = timeZoneOffsetMinutes(new Date(naive - 12 * 3600_000), timeZone);
  const offAfter = timeZoneOffsetMinutes(new Date(naive + 12 * 3600_000), timeZone);
  const candidates = [...new Set([offBefore, offAfter])]
    .map((off) => naive - off * 60_000)
    .filter((t) => toZonedWallTime(new Date(t), timeZone) === formatWall(y, mo, d, h, mi))
    .sort((a, b) => a - b);
  if (candidates[0] !== undefined) return new Date(candidates[0]);
  // Gap (non-existent local time): interpret with the pre-transition offset.
  return new Date(naive - offBefore * 60_000);
}

function pad(n: number, len = 2): string {
  return String(n).padStart(len, '0');
}
function formatWall(y: number, mo: number, d: number, h: number, mi: number): string {
  return `${pad(y, 4)}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}`;
}

/** UTC instant -> "YYYY-MM-DDTHH:mm" wall time in `timeZone` (for datetime-local inputs). */
export function toZonedWallTime(instant: Date | string, timeZone: string): string {
  const d = typeof instant === 'string' ? new Date(instant) : instant;
  const p = wallParts(d, timeZone);
  return formatWall(p.year, p.month, p.day, p.hour, p.minute);
}

export interface EventDateLabels {
  date: string;
  time: string;
  weekday: string;
  tzLabel: string;
}

/** Human labels for an event, always rendered in the event's own time zone. */
export function formatEventDate(
  startIso: string,
  endIso: string | null | undefined,
  timeZone: string,
  locale = 'en-US',
): EventDateLabels {
  const start = new Date(startIso);
  const tz = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
  const date = new Intl.DateTimeFormat(locale, {
    timeZone: tz,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(start);
  const weekday = new Intl.DateTimeFormat(locale, { timeZone: tz, weekday: 'long' }).format(start);
  const tf = new Intl.DateTimeFormat(locale, { timeZone: tz, hour: 'numeric', minute: '2-digit' });
  let time = tf.format(start);
  if (endIso) {
    const end = new Date(endIso);
    const sameDay = toZonedWallTime(start, tz).slice(0, 10) === toZonedWallTime(end, tz).slice(0, 10);
    time = sameDay
      ? `${time} – ${tf.format(end)}`
      : `${time} – ${new Intl.DateTimeFormat(locale, {
          timeZone: tz,
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        }).format(end)}`;
  }
  const tzName =
    new Intl.DateTimeFormat(locale, { timeZone: tz, timeZoneName: 'short' })
      .formatToParts(start)
      .find((p) => p.type === 'timeZoneName')?.value ?? tz;
  return { date, time, weekday, tzLabel: tzName };
}

// ---------------------------------------------------------------------------
// Countdown
// ---------------------------------------------------------------------------
export type CountdownState =
  | { phase: 'upcoming'; days: number; hours: number; minutes: number; seconds: number; totalMs: number }
  | { phase: 'live' }
  | { phase: 'ended' }
  | { phase: 'unscheduled' };

/** Default event length when no end time is set (used to decide "live" vs "ended"). */
export const DEFAULT_EVENT_DURATION_MS = 4 * 3600_000;

/**
 * Countdown between two instants. Time zones do not change the remaining
 * duration (an instant is an instant), which is what makes this DST-safe:
 * the event's zone only matters when converting the admin's wall-clock input.
 */
export function computeCountdown(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
  now: Date = new Date(),
): CountdownState {
  if (!startIso) return { phase: 'unscheduled' };
  const start = new Date(startIso).getTime();
  if (Number.isNaN(start)) return { phase: 'unscheduled' };
  const end = endIso ? new Date(endIso).getTime() : start + DEFAULT_EVENT_DURATION_MS;
  const t = now.getTime();
  if (t >= end) return { phase: 'ended' };
  if (t >= start) return { phase: 'live' };
  const totalMs = start - t;
  const totalSec = Math.floor(totalMs / 1000);
  return {
    phase: 'upcoming',
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
    totalMs,
  };
}

// ---------------------------------------------------------------------------
// Calendar export
// ---------------------------------------------------------------------------
export interface CalendarEvent {
  title: string;
  startIso: string;
  endIso?: string | null;
  timeZone: string;
  location?: string;
  description?: string;
  url?: string;
}

function utcStamp(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

function endOrDefault(ev: CalendarEvent): Date {
  return ev.endIso
    ? new Date(ev.endIso)
    : new Date(new Date(ev.startIso).getTime() + DEFAULT_EVENT_DURATION_MS);
}

export function googleCalendarUrl(ev: CalendarEvent): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates: `${utcStamp(new Date(ev.startIso))}/${utcStamp(endOrDefault(ev))}`,
    ctz: ev.timeZone,
  });
  const details = [ev.description, ev.url].filter(Boolean).join('\n\n');
  if (details) params.set('details', details);
  if (ev.location) params.set('location', ev.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function icsEscape(s: string): string {
  return s.replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\r?\n/g, '\\n');
}

/** RFC 5545 line folding (75 octets; approximated by characters). */
function fold(line: string): string {
  if (line.length <= 74) return line;
  const out: string[] = [];
  for (let i = 0; i < line.length; i += 73) out.push((i === 0 ? '' : ' ') + line.slice(i, i + 73));
  return out.join('\r\n');
}

export function buildIcs(ev: CalendarEvent, uid: string, now: Date = new Date()): string {
  const desc = [ev.description, ev.url].filter(Boolean).join('\n\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//My Special Day//Invitation//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(new Date(ev.startIso))}`,
    `DTEND:${utcStamp(endOrDefault(ev))}`,
    `SUMMARY:${icsEscape(ev.title)}`,
    ...(ev.location ? [`LOCATION:${icsEscape(ev.location)}`] : []),
    ...(desc ? [`DESCRIPTION:${icsEscape(desc)}`] : []),
    ...(ev.url ? [`URL:${ev.url}`] : []),
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(`Tomorrow: ${ev.title}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
