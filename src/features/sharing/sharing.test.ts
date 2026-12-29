import { describe, expect, it, vi } from 'vitest';
import {
  defaultMessage,
  emailUrl,
  guestLink,
  guestMessage,
  shareUrl,
  smsUrl,
  GUEST_TEMPLATES,
  type GuestTemplateKey,
} from './share';
import { qrFileName, qrModuleCount, qrSvg } from './qr';
import { buildOgMeta, escapeHtml, genericOgMeta, ogDescription, pickShareImage, renderOgHtml } from './og';
import {
  createPublishHandler,
  DEBOUNCE_SECONDS,
  type PublishDeps,
} from '../../../supabase/functions/trigger-publish/handler.ts';
import { contentSecurityPolicy } from '../../../vite.config';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const ctx = {
  url: 'https://myspecialdayinvitation.github.io/invitation-platform/invite/ava-turns-1?g=AB12&x=1',
  title: 'Ava & Ben’s “Party” #1',
  summary: 'Saturday, March 14, 2027 · 3:00 PM',
};

describe('share links', () => {
  it('encodes every value (no raw &, #, ?, quotes or spaces leak into the target URL)', () => {
    for (const t of [
      'messenger',
      'facebook',
      'whatsapp',
      'viber',
      'sms',
      'email',
      'telegram',
      'x',
    ] as const) {
      for (const ua of [IPHONE, ANDROID, DESKTOP]) {
        const u = shareUrl(t, ctx, { ua });
        const query = u.slice(u.indexOf('?') + 1);
        expect(query, `${t}`).not.toMatch(/[ #"“”’]/);
        // the invitation URL round-trips exactly
        const decoded = decodeURIComponent(query);
        expect(decoded, `${t}`).toContain(ctx.url);
      }
    }
  });
  it('Messenger: app deep link on phones, Facebook share dialog on desktop', () => {
    expect(shareUrl('messenger', ctx, { ua: IPHONE })).toMatch(
      /^fb-messenger:\/\/share\?link=https%3A%2F%2F/,
    );
    expect(shareUrl('messenger', ctx, { ua: DESKTOP })).toMatch(
      /^https:\/\/www\.facebook\.com\/sharer\/sharer\.php\?u=/,
    );
  });
  it('Viber uses viber://forward?text= and WhatsApp wa.me with an optional phone', () => {
    expect(shareUrl('viber', ctx)).toMatch(/^viber:\/\/forward\?text=/);
    expect(shareUrl('whatsapp', ctx, { phone: '+63 917 123 4567' })).toMatch(
      /^https:\/\/wa\.me\/639171234567\?text=/,
    );
  });
  it('SMS separator differs between iOS (&) and Android (?)', () => {
    expect(smsUrl('hi there', IPHONE)).toBe('sms:&body=hi%20there');
    expect(smsUrl('hi there', ANDROID)).toBe('sms:?body=hi%20there');
    expect(smsUrl('hi', ANDROID, '+63 917-123')).toBe('sms:+63917123?body=hi');
  });
  it('email: subject + multi-line body encoded, @ kept readable', () => {
    const u = emailUrl('Invitation: A&B', 'line 1\nline 2', 'ana@example.com');
    expect(u).toBe('mailto:ana@example.com?subject=Invitation%3A%20A%26B&body=line%201%0Aline%202');
    const share = shareUrl('email', ctx);
    expect(decodeURIComponent(share)).toContain('Open the invitation for all the details');
  });
  it('personalised guest templates use the first name, seats and the private link', () => {
    for (const k of Object.keys(GUEST_TEMPLATES) as GuestTemplateKey[]) {
      const m = guestMessage({ ...ctx, guestName: '  Maria Clara Santos ', seatsNote: '2 seats' }, k);
      expect(m).toContain(ctx.url);
      expect(m).toMatch(/Maria/);
      expect(m).not.toMatch(/\n{3,}/);
    }
    expect(guestMessage({ ...ctx, guestName: 'Maria Clara' }, 'warm')).toMatch(/^Hi Maria!/);
    expect(defaultMessage(ctx).split('\n')).toEqual([`You're invited: ${ctx.title}`, ctx.summary, ctx.url]);
  });
  it('guestLink sets ?g= safely', () => {
    expect(guestLink('https://x.test/invite/a', 'AB12')).toBe('https://x.test/invite/a?g=AB12');
    expect(guestLink('https://x.test/invite/a?g=OLD', 'NEW1')).toBe('https://x.test/invite/a?g=NEW1');
  });
});

describe('QR codes', () => {
  it('SVG includes the quiet zone and is deterministic', async () => {
    const url = 'https://myspecialdayinvitation.github.io/invitation-platform/invite/ava';
    const svg = await qrSvg(url, { margin: 4 });
    const n = qrModuleCount(url);
    expect(svg).toMatch(/^<svg/);
    // viewBox = modules + 2 * quiet zone
    expect(svg).toContain(`viewBox="0 0 ${n + 8} ${n + 8}"`);
    expect(await qrSvg(url, { margin: 4 })).toBe(svg);
  });
  it('file names are safe', () => {
    expect(qrFileName('ava-turns-1', 'Maria Clara!')).toBe('ava-turns-1-mariaclara-qr');
    expect(qrFileName('../../etc')).toBe('etc-qr');
  });
});

describe('Open Graph pre-render', () => {
  const src = {
    slug: 'ava-turns-1',
    title: 'Ava turns 1',
    event: {
      celebrant_name: 'Ava <script>',
      start_at: '2027-03-14T07:00:00Z',
      end_at: '2027-03-14T11:00:00Z',
      time_zone: 'Asia/Manila',
      venue_name: 'Garden "Pavilion"',
    },
    image: null,
    ornament: 'crown',
  };
  it('title/description use the event time zone and escape HTML', () => {
    const m = buildOgMeta(src);
    expect(m.title).toBe('Ava turns 1 · Ava <script>');
    expect(ogDescription(src)).toBe(
      'Sunday, March 14, 2027 · 3:00 PM – 7:00 PM · Garden "Pavilion". You\'re invited! Tap to open the invitation and RSVP.',
    );
    expect(m.url).toBe('https://myspecialdayinvitation.github.io/invitation-platform/invite/ava-turns-1/');
    expect(m.image).toBe('https://myspecialdayinvitation.github.io/invitation-platform/og/crown.jpg');
    const shell =
      '<html><head><title>My Special Day</title><!-- seo:start --><meta name="description" content="x" /><!-- seo:end --></head><body></body></html>';
    const html = renderOgHtml(shell, m);
    expect(html).toContain('<title>Ava turns 1 · Ava &lt;script&gt;</title>');
    expect(html).not.toContain('<script>');
    expect(html).toContain(
      'property="og:image" content="https://myspecialdayinvitation.github.io/invitation-platform/og/crown.jpg"',
    );
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain(
      'rel="canonical" href="https://myspecialdayinvitation.github.io/invitation-platform/invite/ava-turns-1/"',
    );
    expect(html).toContain('og:image:width" content="1200"');
    expect(html.match(/name="description"/g)).toHaveLength(1);
  });
  it('uses the cover photo, then hero photo (https only); unknown ornaments fall back to default', () => {
    expect(
      pickShareImage([
        { type: 'hero', sort_order: 1, content: { image: 'https://cdn.test/hero.webp' } },
        { type: 'cover', sort_order: 0, content: { image: 'https://cdn.test/cover.webp' } },
      ]),
    ).toBe('https://cdn.test/cover.webp');
    expect(pickShareImage([{ type: 'hero', content: { image: 'javascript:alert(1)' } }])).toBeNull();
    expect(buildOgMeta({ ...src, image: 'https://cdn.test/a.jpg' }).image).toBe('https://cdn.test/a.jpg');
    expect(buildOgMeta({ ...src, ornament: 'nope' }).image).toMatch(/og\/default\.jpg$/);
  });
  it('generic meta has no personal details and escapeHtml covers quotes', () => {
    const g = genericOgMeta();
    expect(g.title).toBe("You're invited · My Special Day");
    expect(escapeHtml(`<a href="x" onclick='y'>&`)).toBe(
      '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;',
    );
  });
  it('refuses a shell without the SEO block (build misconfiguration)', () => {
    expect(() => renderOgHtml('<html></html>', genericOgMeta())).toThrow(/seo:start/);
  });
});

describe('Content-Security-Policy', () => {
  it('only same-origin scripts; Supabase + realtime allowed; https upgrade only for https projects', () => {
    const csp = contentSecurityPolicy('https://abc.supabase.co');
    expect(csp).toContain("script-src 'self';");
    expect(csp).not.toMatch(/script-src[^;]*unsafe/);
    expect(csp).toContain(
      "connect-src 'self' https://abc.supabase.co wss://abc.supabase.co https://api.github.com",
    );
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain('frame-src https://www.youtube-nocookie.com');
    expect(csp).toContain('upgrade-insecure-requests');
    const local = contentSecurityPolicy('http://127.0.0.1:54321');
    expect(local).toContain('ws://127.0.0.1:54321');
    expect(local).not.toContain('upgrade-insecure-requests');
  });
});

// ---------------------------------------------------------------------------
// trigger-publish Edge Function handler
// ---------------------------------------------------------------------------
function publishSetup(
  over: Partial<PublishDeps['env']> = {},
  last: string | null = null,
  now = Date.parse('2027-01-01T00:10:00Z'),
) {
  const rows: Record<string, unknown>[] = [];
  const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  const handle = createPublishHandler({
    verifyAdmin: async (a) => (a === 'Bearer admin' ? 'user-1' : null),
    lastDispatchAt: async () => last,
    record: async (r) => {
      rows.push(r as unknown as Record<string, unknown>);
    },
    env: { githubToken: 'tok', repo: 'o/r', allowedOrigins: ['https://ok.test'], ...over },
    fetchImpl,
    now: () => now,
  });
  return { handle, rows, fetchImpl };
}
const preq = (body: unknown, auth = 'Bearer admin', origin = 'https://ok.test') =>
  new Request('https://fn.test/trigger-publish', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: auth, origin },
    body: JSON.stringify(body),
  });

describe('trigger-publish handler', () => {
  it('requires an admin and an allowed origin', async () => {
    const { handle, fetchImpl } = publishSetup();
    expect((await handle(preq({ slug: 'a' }, 'Bearer anon'))).status).toBe(403);
    expect((await handle(preq({ slug: 'a' }, 'Bearer admin', 'https://evil.test'))).status).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('without GITHUB_DISPATCH_TOKEN it answers configured:false and never calls GitHub', async () => {
    const { handle, rows, fetchImpl } = publishSetup({ githubToken: undefined });
    const r = await handle(preq({ action: 'dispatch', slug: 'ava', reason: 'publish' }));
    expect(await r.json()).toEqual({ ok: true, configured: false, dispatched: false });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(rows[0]).toMatchObject({
      outcome: 'not_configured',
      slug: 'ava',
      reason: 'publish',
      requested_by: 'user-1',
    });
  });
  it('dispatches repository_dispatch "publish" with the token, then debounces for 2 minutes', async () => {
    const { handle, fetchImpl, rows } = publishSetup();
    const r = await handle(preq({ slug: 'ava', reason: 'publish' }));
    expect(await r.json()).toMatchObject({ ok: true, dispatched: true });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('https://api.github.com/repos/o/r/dispatches');
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer tok' });
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      event_type: 'publish',
      client_payload: { slug: 'ava', reason: 'publish' },
    });
    expect(rows[0]).toMatchObject({ outcome: 'dispatched' });

    const recent = new Date(
      Date.parse('2027-01-01T00:10:00Z') - (DEBOUNCE_SECONDS - 10) * 1000,
    ).toISOString();
    const d = publishSetup({}, recent);
    const r2 = await d.handle(preq({ slug: 'ava' }));
    expect(await r2.json()).toMatchObject({ dispatched: false, debounced: true });
    expect(d.fetchImpl).not.toHaveBeenCalled();
    expect(d.rows[0]).toMatchObject({ outcome: 'debounced', reason: 'manual' });
  });
  it('reports GitHub failures honestly (502) and never echoes the token', async () => {
    const { handle, fetchImpl, rows } = publishSetup();
    fetchImpl.mockResolvedValueOnce(new Response('{"message":"Bad credentials"}', { status: 401 }));
    const r = await handle(preq({ slug: 'ava' }));
    expect(r.status).toBe(502);
    const text = await r.text();
    expect(text).not.toContain('tok');
    expect(rows[0]).toMatchObject({ outcome: 'failed', detail: 'GitHub responded 401' });
  });
  it('status action reports configuration without dispatching; bad slugs are dropped', async () => {
    const { handle, fetchImpl } = publishSetup({}, '2027-01-01T00:00:00Z');
    const r = await handle(preq({ action: 'status' }));
    expect(await r.json()).toEqual({
      ok: true,
      configured: true,
      last_dispatch_at: '2027-01-01T00:00:00Z',
      repo: 'o/r',
    });
    await handle(preq({ slug: '../../x' }));
    expect(JSON.parse(fetchImpl.mock.calls[0]![1].body as string).client_payload.slug).toBeNull();
  });
});
