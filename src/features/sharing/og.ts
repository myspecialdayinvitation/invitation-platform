/**
 * Link-preview (Open Graph / Twitter card) HTML for pre-rendered invitation
 * pages. Pure and dependency-free so it runs both in Vitest and in the
 * GitHub Actions prerender step (`node scripts/prerender-invitations.ts`).
 *
 * Crawlers (Facebook/Messenger, Viber, WhatsApp, X, Slack, iMessage) do not
 * run JavaScript, so each public invitation gets a static copy of the SPA
 * shell at /invite/<slug>/index.html with its own <title> and meta tags. The
 * SPA then boots normally on that path.
 */
import { formatEventDate } from '../../lib/time.ts';

export const SITE_ORIGIN = 'https://myspecialdayinvitation.github.io';
export const SITE_BASE = '/invitation-platform/';
export const SITE_NAME = 'My Special Day';

export interface OgSource {
  slug: string;
  title: string;
  event: {
    celebrant_name?: string | null;
    couple_name_1?: string | null;
    couple_name_2?: string | null;
    event_label?: string | null;
    start_at?: string | null;
    end_at?: string | null;
    time_zone?: string | null;
    venue_name?: string | null;
    address?: string | null;
  } | null;
  /** cover / hero image URL (absolute https) if any */
  image?: string | null;
  /** theme ornament key -> default image og/<ornament>.jpg */
  ornament?: string | null;
}

export interface OgMeta {
  title: string;
  description: string;
  url: string;
  image: string;
  imageAlt: string;
  /** true when `image` is one of our 1200x630 defaults */
  defaultImage: boolean;
}

/** Ornaments that have a generated default image in public/og/. */
export const DEFAULT_OG_ORNAMENTS = [
  'hairline',
  'clouds',
  'floral',
  'emerald',
  'classic',
  'leaf',
  'crown',
  'stars',
  'confetti',
  'deco',
  'twine',
  'grid',
  'monstera',
  'capiz',
] as const;

export function siteUrl(path = ''): string {
  return `${SITE_ORIGIN}${SITE_BASE}${path.replace(/^\//, '')}`;
}

export function inviteUrl(slug: string): string {
  return siteUrl(`invite/${slug}/`);
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;',
  );
}

function clean(s: string | null | undefined, max = 200): string {
  return (s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function displayNamesOf(e: OgSource['event']): string {
  if (!e) return '';
  const a = clean(e.couple_name_1, 80);
  const b = clean(e.couple_name_2, 80);
  if (a && b) return `${a} & ${b}`;
  return clean(e.celebrant_name, 120) || a || b;
}

export function ogTitle(src: OgSource): string {
  const title = clean(src.title, 120) || 'You are invited';
  const names = displayNamesOf(src.event);
  return names && !title.toLowerCase().includes(names.toLowerCase()) ? `${title} · ${names}` : title;
}

/** "Saturday, March 14, 2027 · 3:00 PM – 7:00 PM · Garden Pavilion" (event time zone). */
export function eventSummaryLine(e: OgSource['event']): string {
  const parts: string[] = [];
  if (e?.start_at) {
    try {
      const d = formatEventDate(e.start_at, e.end_at ?? null, e.time_zone || 'Asia/Manila');
      parts.push(`${d.date} · ${d.time}`);
    } catch {
      /* invalid date: skip */
    }
  }
  const place = clean(e?.venue_name, 120);
  if (place) parts.push(place);
  return parts.join(' · ');
}

export function ogDescription(src: OgSource): string {
  const line = eventSummaryLine(src.event);
  const lead = "You're invited! Tap to open the invitation and RSVP.";
  return (line ? `${line}. ${lead}` : lead).slice(0, 300);
}

export function ogImage(src: OgSource): { url: string; isDefault: boolean } {
  const img = (src.image ?? '').trim();
  if (/^https:\/\/[^\s"'<>]+$/i.test(img)) return { url: img, isDefault: false };
  const orn = (DEFAULT_OG_ORNAMENTS as readonly string[]).includes(src.ornament ?? '')
    ? src.ornament
    : 'default';
  return { url: siteUrl(`og/${orn}.jpg`), isDefault: true };
}

export function buildOgMeta(src: OgSource): OgMeta {
  const img = ogImage(src);
  const title = ogTitle(src);
  return {
    title,
    description: ogDescription(src),
    url: inviteUrl(src.slug),
    image: img.url,
    imageAlt: `Invitation: ${title}`,
    defaultImage: img.isDefault,
  };
}

/** Generic preview (private invitations, unknown links, the app itself). */
export function genericOgMeta(url = siteUrl()): OgMeta {
  return {
    title: `You're invited · ${SITE_NAME}`,
    description: 'Open your personal invitation for the details and to RSVP.',
    url,
    image: siteUrl('og/default.jpg'),
    imageAlt: 'Digital invitation',
    defaultImage: true,
  };
}

export function metaTags(m: OgMeta): string {
  const a = escapeHtml;
  const tags = [
    `<meta name="description" content="${a(m.description)}" />`,
    `<link rel="canonical" href="${a(m.url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${a(SITE_NAME)}" />`,
    `<meta property="og:title" content="${a(m.title)}" />`,
    `<meta property="og:description" content="${a(m.description)}" />`,
    `<meta property="og:url" content="${a(m.url)}" />`,
    `<meta property="og:image" content="${a(m.image)}" />`,
    `<meta property="og:image:alt" content="${a(m.imageAlt)}" />`,
    ...(m.defaultImage
      ? [
          `<meta property="og:image:width" content="1200" />`,
          `<meta property="og:image:height" content="630" />`,
          `<meta property="og:image:type" content="image/jpeg" />`,
        ]
      : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${a(m.title)}" />`,
    `<meta name="twitter:description" content="${a(m.description)}" />`,
    `<meta name="twitter:image" content="${a(m.image)}" />`,
  ];
  return tags.join('\n    ');
}

const SEO_BLOCK = /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/;

/**
 * Returns the SPA shell with the <title> and the SEO block replaced. The
 * shell (dist/index.html) must contain `<!-- seo:start --> ... <!-- seo:end -->`.
 */
export function renderOgHtml(shell: string, m: OgMeta): string {
  if (!SEO_BLOCK.test(shell)) throw new Error('SPA shell has no <!-- seo:start --> block');
  return shell
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(m.title)}</title>`)
    .replace(SEO_BLOCK, `<!-- seo:start -->\n    ${metaTags(m)}\n    <!-- seo:end -->`);
}

/** Image to use from section content: cover photo first, then hero photo. */
export function pickShareImage(
  sections: { type: string; is_visible?: boolean; sort_order?: number; content: unknown }[],
): string | null {
  const ordered = [...sections]
    .filter((s) => s.is_visible !== false)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  for (const type of ['cover', 'hero']) {
    const s = ordered.find((x) => x.type === type);
    const c = s?.content as Record<string, unknown> | null | undefined;
    const v = c && typeof c.image === 'string' ? c.image.trim() : '';
    if (/^https:\/\//i.test(v)) return v;
  }
  return null;
}
