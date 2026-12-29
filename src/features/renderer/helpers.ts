import type { EventInfo, RenderModel } from '@/features/invitations/model';
import { parseLatLngFromMapsUrl, type MapTarget } from '@/lib/links';
import type { CalendarEvent } from '@/lib/time';

// ---------------------------------------------------------------------------
// Lenient content readers (content is already normalised by readSectionContent,
// but the renderer must never crash on odd data).
// ---------------------------------------------------------------------------
export function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}
export function bool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}
export function items(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v)
    ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x))
    : [];
}
export function lines(v: unknown): string[] {
  return str(v)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}
/** Paragraphs separated by blank lines (single newlines are kept via CSS pre-line). */
export function paragraphs(v: unknown): string[] {
  return str(v)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
export function isHttpUrl(v: unknown): v is string {
  return typeof v === 'string' && /^https?:\/\/\S+$/i.test(v.trim());
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------
export interface DisplayNames {
  kind: 'couple' | 'single' | 'title';
  parts: string[];
  text: string;
}

export function displayNames(model: RenderModel): DisplayNames {
  const e = model.event;
  const c1 = str(e.couple_name_1);
  const c2 = str(e.couple_name_2);
  if (c1 && c2) return { kind: 'couple', parts: [c1, c2], text: `${c1} & ${c2}` };
  const celebrant = str(e.celebrant_name);
  if (celebrant) return { kind: 'single', parts: [celebrant], text: celebrant };
  const one = c1 || c2;
  if (one) return { kind: 'single', parts: [one], text: one };
  const title = str(model.invitation.title) || 'Our celebration';
  return { kind: 'title', parts: [title], text: title };
}

export function initials(model: RenderModel): string {
  const n = displayNames(model);
  const first = (s: string) => (s.match(/\p{L}|\p{N}/u)?.[0] ?? '').toUpperCase();
  if (n.kind === 'couple') return `${first(n.parts[0] ?? '')}&${first(n.parts[1] ?? '')}`;
  return first(n.parts[0] ?? '') || '♥';
}

export function locationText(e: Pick<EventInfo, 'venue_name' | 'address'>): string {
  return [str(e.venue_name), str(e.address)].filter(Boolean).join(', ');
}

export function mapTarget(e: EventInfo): MapTarget {
  const latLng =
    e.latitude !== null && e.longitude !== null && Number.isFinite(e.latitude) && Number.isFinite(e.longitude)
      ? { lat: e.latitude, lng: e.longitude }
      : parseLatLngFromMapsUrl(e.maps_url);
  return { latLng, query: locationText(e) };
}

export function calendarEvent(model: RenderModel, url?: string): CalendarEvent | null {
  const e = model.event;
  if (!e.start_at) return null;
  const desc = [str(e.message), e.dress_code ? `Dress code: ${str(e.dress_code)}` : '']
    .filter(Boolean)
    .join('\n');
  const loc = locationText(e);
  return {
    title: str(model.invitation.title) || displayNames(model).text,
    startIso: e.start_at,
    endIso: e.end_at,
    timeZone: e.time_zone,
    ...(loc ? { location: loc } : {}),
    ...(desc ? { description: desc } : {}),
    ...(url ? { url } : {}),
  };
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^0-9+]/g, '')}`;
}

// ---------------------------------------------------------------------------
// Color helpers (used to pick readable text on palette colors)
// ---------------------------------------------------------------------------
function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
/** Text color (white or near-black) with the best contrast on `bg`. */
export function onColor(bg: string, dark = '#1A1A1A', light = '#FFFFFF'): string {
  return contrastRatio(bg, light) >= contrastRatio(bg, dark) ? light : dark;
}
export function isDark(hex: string): boolean {
  return luminance(hex) < 0.2;
}
/** Hex color with alpha (0-1) as rgba(). */
export function alpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
/** Linear mix of two hex colors (t = share of `b`). */
export function mix(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const out = ca.map((v, i) => Math.round(v + ((cb[i] ?? 0) - v) * t));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Nudges `fg` toward black or white (whichever contrasts with `bg`) until the
 * WCAG ratio reaches `min`. Keeps user palettes readable (AA).
 */
export function ensureContrast(fg: string, bg: string, min: number): string {
  if (contrastRatio(fg, bg) >= min) return fg;
  const target = isDark(bg) ? '#FFFFFF' : '#000000';
  for (let t = 0.08; t <= 1; t += 0.08) {
    const c = mix(fg, target, t);
    if (contrastRatio(c, bg) >= min) return c;
  }
  return target;
}
