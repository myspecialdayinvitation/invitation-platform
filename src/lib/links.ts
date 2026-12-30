/** Map and video link helpers shared by the wizard and the invitation renderer. */

export interface LatLng {
  lat: number;
  lng: number;
}

function validLatLng(lat: number, lng: number): LatLng | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

const PAIR = String.raw`(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)`;

/**
 * Extracts coordinates from common Google Maps URL shapes:
 *   .../@14.5547,121.0244,17z   ?q=14.55,121.02   ?ll=..   ?query=..   ?destination=..
 *   .../data=!3d14.5547!4d121.0244   and plain "14.5547, 121.0244" text.
 * Short links (maps.app.goo.gl) cannot be resolved in the browser -> null.
 */
export function parseLatLngFromMapsUrl(input: string | null | undefined): LatLng | null {
  if (!input) return null;
  const text = input.trim();
  const plain = new RegExp(`^${PAIR}$`).exec(text);
  if (plain) return validLatLng(Number(plain[1]), Number(plain[2]));

  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    /* keep raw */
  }
  const bang = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(decoded);
  if (bang) return validLatLng(Number(bang[1]), Number(bang[2]));

  try {
    const url = new URL(decoded);
    for (const key of ['q', 'query', 'll', 'destination', 'daddr', 'center', 'sll']) {
      const v = url.searchParams.get(key);
      const m = v ? new RegExp(`^\\s*${PAIR}\\s*$`).exec(v) : null;
      if (m) return validLatLng(Number(m[1]), Number(m[2]));
    }
  } catch {
    /* not a URL */
  }
  const at = new RegExp(`@${PAIR}`).exec(decoded);
  if (at) return validLatLng(Number(at[1]), Number(at[2]));
  return null;
}

export function isShortMapsLink(url: string | null | undefined): boolean {
  return !!url && /^(https?:\/\/)?(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(url.trim());
}

export interface MapTarget {
  latLng?: LatLng | null | undefined;
  query?: string | null | undefined; // venue name + address
}

function q(t: MapTarget): string {
  return t.latLng ? `${t.latLng.lat},${t.latLng.lng}` : (t.query ?? '').trim();
}

export function hasMapTarget(t: MapTarget): boolean {
  return q(t).length > 0;
}

export function googleMapsEmbedUrl(t: MapTarget): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(q(t))}&z=16&output=embed`;
}
export function googleDirectionsUrl(t: MapTarget): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q(t))}`;
}
export function appleMapsUrl(t: MapTarget): string {
  return `https://maps.apple.com/?daddr=${encodeURIComponent(q(t))}`;
}
export function wazeUrl(t: MapTarget): string {
  return t.latLng
    ? `https://waze.com/ul?ll=${encodeURIComponent(q(t))}&navigate=yes`
    : `https://waze.com/ul?q=${encodeURIComponent(q(t))}&navigate=yes`;
}

// ---------------------------------------------------------------------------
// Video embeds (YouTube / Vimeo). Never autoplay with sound.
// ---------------------------------------------------------------------------
export type VideoEmbed =
  | { provider: 'youtube'; id: string; embedUrl: string; thumbnailUrl: string }
  | { provider: 'vimeo'; id: string; embedUrl: string; thumbnailUrl: null };

export function parseVideoUrl(input: string | null | undefined): VideoEmbed | null {
  if (!input) return null;
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, '');
  let yt: string | null = null;
  if (host === 'youtu.be') yt = url.pathname.slice(1).split('/')[0] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
    if (url.pathname === '/watch') yt = url.searchParams.get('v');
    else {
      const m = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(url.pathname);
      yt = m?.[1] ?? null;
    }
  }
  if (yt && /^[A-Za-z0-9_-]{6,20}$/.test(yt)) {
    return {
      provider: 'youtube',
      id: yt,
      embedUrl: `https://www.youtube-nocookie.com/embed/${yt}?rel=0&playsinline=1`,
      thumbnailUrl: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`,
    };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = /\/(?:video\/)?(\d{6,12})(?:\/([A-Za-z0-9]+))?/.exec(url.pathname);
    if (m?.[1]) {
      const hash = m[2] ?? url.searchParams.get('h');
      return {
        provider: 'vimeo',
        id: m[1],
        embedUrl: `https://player.vimeo.com/video/${m[1]}?dnt=1${hash ? `&h=${hash}` : ''}`,
        thumbnailUrl: null,
      };
    }
  }
  return null;
}

/** Absolute public URL for an invitation on GitHub Pages. */
export const PUBLIC_SITE_ORIGIN = 'https://myspecialdayinvitation.github.io';
export function publicInvitationUrl(slug: string): string {
  return `${PUBLIC_SITE_ORIGIN}${import.meta.env.BASE_URL.replace(/\/$/, '')}/invite/${slug}`;
}

export function localClientRsvpPath(token: string): string {
  return `/client/${encodeURIComponent(token)}`;
}

export function clientRsvpUrl(token: string): string {
  return `${PUBLIC_SITE_ORIGIN}${import.meta.env.BASE_URL.replace(/\/$/, '')}${localClientRsvpPath(token)}`;
}

/**
 * Turns a Facebook username, @handle, m.me/..., messenger.com/t/... or
 * facebook.com/... URL into a clean https://m.me/<handle> link.
 */
export function normalizeMessengerUrl(raw: string): string | null {
  const input = raw.trim();
  if (!input) return null;
  let handle = input.replace(/^@/, '');
  if (/^https?:\/\//i.test(handle) || /^(www\.)?(m\.me|messenger\.com|facebook\.com|fb\.com)\//i.test(handle)) {
    try {
      const u = new URL(/^https?:\/\//i.test(handle) ? handle : `https://${handle}`);
      const host = u.hostname.replace(/^www\.|^m\.|^mobile\./, '').toLowerCase();
      const segs = u.pathname.split('/').filter(Boolean);
      if (host === 'm.me' || host === 'fb.com') handle = segs[0] ?? '';
      else if (host === 'messenger.com') handle = segs[0] === 't' ? (segs[1] ?? '') : (segs[0] ?? '');
      else if (host === 'facebook.com') {
        if (segs[0] === 'profile.php') handle = u.searchParams.get('id') ?? '';
        else handle = segs[0] ?? '';
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }
  handle = handle.replace(/[/?#].*$/, '').trim();
  if (!/^[A-Za-z0-9._-]{3,80}$/.test(handle)) return null;
  return `https://m.me/${handle}`;
}
