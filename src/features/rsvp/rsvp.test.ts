import { describe, expect, it, vi } from 'vitest';
import {
  botCheck,
  clientIp,
  MemoryRateLimiter,
  MIN_FILL_MS,
  sanitizeText,
  slidingWindow,
  submitRequestSchema,
  toCorePayload,
} from '../../../supabase/functions/_shared/rsvp.ts';
import { adminRsvpEmail, sendEmail } from '../../../supabase/functions/_shared/email.ts';
import { createHandler, type HandlerDeps } from '../../../supabase/functions/submit-rsvp/handler.ts';
import { DEFAULT_RSVP, type RsvpSettings } from '@/features/invitations/model';
import { isRsvpClosed, maxAttendees, toSubmitFields, validateRsvp, emptyValues } from './model';

// ---------------------------------------------------------------------------
// Client model
// ---------------------------------------------------------------------------
const settings = (p: Partial<RsvpSettings> = {}): RsvpSettings => ({ ...DEFAULT_RSVP, ...p });

describe('RSVP limits (mirror of rsvp_max_attendees)', () => {
  it('uses guest seats (+1) for guests on the list', () => {
    expect(maxAttendees(settings({ max_per_guest: 5 }), { allowed_seats: 2, plus_one_allowed: true })).toBe(
      3,
    );
    expect(maxAttendees(settings({ max_per_guest: 5 }), { allowed_seats: 2, plus_one_allowed: false })).toBe(
      2,
    );
  });
  it('uses max_per_guest (+1 plus-one) for public links', () => {
    expect(maxAttendees(settings({ max_per_guest: 2, allow_plus_one: false }), null)).toBe(2);
    expect(maxAttendees(settings({ max_per_guest: 2, allow_plus_one: true }), null)).toBe(3);
  });
  it('closes after the deadline', () => {
    expect(isRsvpClosed({ deadline: '2020-01-01T00:00:00Z' })).toBe(true);
    expect(isRsvpClosed({ deadline: null })).toBe(false);
  });
});

describe('validateRsvp', () => {
  const s = settings({
    attendance_options: ['accept', 'decline'],
    collect_email: true,
    collect_meal: true,
    meal_options: ['Beef'],
    custom_questions: [{ id: 'q', label: 'Song', type: 'choice', required: true, options: ['A', 'B'] }],
  });
  const base = {
    ...emptyValues(s, null),
    name: 'Ana',
    attendance: 'accept' as const,
    consent: true,
    answers: { q: 'A' },
  };
  it('accepts a complete answer', () => expect(validateRsvp(base, s, 2)).toEqual({}));
  it('flags missing name, consent, bad email, too many guests, invalid choices', () => {
    const e = validateRsvp(
      {
        ...base,
        name: ' ',
        consent: false,
        email: 'x@',
        attendee_count: 3,
        meal: 'Fish',
        answers: { q: 'C' },
      },
      s,
      2,
    );
    expect(Object.keys(e).sort()).toEqual([
      'answers.q',
      'attendee_count',
      'consent',
      'email',
      'meal',
      'name',
    ]);
  });
  it('does not require answers when declining', () => {
    expect(validateRsvp({ ...base, attendance: 'decline', answers: {} }, s, 2)).toEqual({});
  });
  it('builds the submit payload (decline clears counts and companions)', () => {
    const f = toSubmitFields({ ...base, attendance: 'decline', attendee_count: 2, companions: ['x'] }, s);
    expect(f).toMatchObject({ attendee_count: 0, companions: [], meal: '' });
    const g = toSubmitFields({ ...base, attendee_count: 2, companions: ['Ben', 'extra'] }, s);
    expect(g.companions).toEqual(['Ben']);
  });
});

// ---------------------------------------------------------------------------
// Shared edge-function logic
// ---------------------------------------------------------------------------
describe('sanitizeText', () => {
  it('strips control and bidi characters, trims and caps length', () => {
    expect(sanitizeText('  hi\u0000 there\u202E\r\nnext  ', 100)).toBe('hi there\nnext');
    expect(sanitizeText('x'.repeat(50), 10)).toHaveLength(10);
    expect(sanitizeText(42, 10)).toBe('');
  });
});

describe('submitRequestSchema', () => {
  const valid = {
    action: 'submit',
    slug: 'sofia-turns-one',
    started_at: Date.now(),
    name: ' Ana ',
    attendance: 'accept',
    attendee_count: 2,
    companions: ['  Ben  ', '', 7],
    answers: { q1: true, q2: ' x ' },
    consent: true,
  };
  it('parses and sanitises', () => {
    const r = submitRequestSchema.parse(valid);
    expect(r.name).toBe('Ana');
    expect(r.companions).toEqual(['Ben']); // non-strings are dropped
    expect(r.answers).toEqual({ q1: 'yes', q2: 'x' });
  });
  it('rejects bad slugs, codes and counts', () => {
    expect(submitRequestSchema.safeParse({ ...valid, slug: '../etc' }).success).toBe(false);
    expect(submitRequestSchema.safeParse({ ...valid, code: "x' or 1=1" }).success).toBe(false);
    expect(submitRequestSchema.safeParse({ ...valid, attendee_count: 51 }).success).toBe(false);
    expect(submitRequestSchema.safeParse({ ...valid, attendance: 'yes' }).success).toBe(false);
  });
  it('maps to the core payload', () => {
    const p = toCorePayload(submitRequestSchema.parse({ ...valid, code: 'ab12cd', attendance: 'decline' }), {
      ip_hash: 'i',
      device_hash: 'd',
    });
    expect(p).toMatchObject({ code: 'AB12CD', attendee_count: 0, companions: [], email: null });
  });
});

describe('anti-abuse', () => {
  it('honeypot and minimum fill time', () => {
    const now = 1_000_000;
    expect(botCheck({ website: 'http://spam', started_at: 0 }, now)).toBe('honeypot');
    expect(botCheck({ website: '', started_at: now - MIN_FILL_MS + 1 }, now)).toBe('too_fast');
    expect(botCheck({ website: null, started_at: now - MIN_FILL_MS }, now)).toBe('ok');
  });
  it('sliding window', () => {
    let hits: number[] = [];
    for (let t = 0; t < 3; t++) {
      const r = slidingWindow(hits, t * 1000, 3, 10_000);
      expect(r.allowed).toBe(true);
      hits = r.hits;
    }
    const blocked = slidingWindow(hits, 3000, 3, 10_000);
    expect(blocked).toMatchObject({ allowed: false, retryAfterMs: 7000 });
    expect(slidingWindow(hits, 10_001, 3, 10_000).allowed).toBe(true); // oldest expired
  });
  it('memory limiter is per key and bounded', () => {
    const m = new MemoryRateLimiter(2, 1000, 2);
    expect(m.hit('a', 0).allowed).toBe(true);
    expect(m.hit('a', 1).allowed).toBe(true);
    expect(m.hit('a', 2).allowed).toBe(false);
    expect(m.hit('b', 2).allowed).toBe(true);
    expect(m.hit('c', 2).allowed).toBe(true); // evicts 'a'
    expect(m.hit('a', 3).allowed).toBe(true);
  });
  it('reads the client IP from proxy headers', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }))).toBe('1.2.3.4');
    expect(clientIp(new Headers({ 'cf-connecting-ip': '5.6.7.8' }))).toBe('5.6.7.8');
    expect(clientIp(new Headers())).toBe('unknown');
  });
});

describe('email adapter', () => {
  it('is skipped unless key and sender are configured', async () => {
    const f = vi.fn();
    expect(
      await sendEmail({ apiKey: undefined, from: 'a@b.co' }, { to: ['x@y.co'], subject: 's', text: 't' }, f),
    ).toEqual({
      status: 'skipped',
      reason: 'not_configured',
    });
    expect(f).not.toHaveBeenCalled();
  });
  it('sends via Resend when configured', async () => {
    const f = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    const r = await sendEmail(
      { apiKey: 'k', from: 'RSVP <r@b.co>' },
      { to: ['x@y.co', 'bad'], subject: 's', text: 't' },
      f,
    );
    expect(r.status).toBe('sent');
    const body = JSON.parse(f.mock.calls[0]![1].body as string) as { to: string[] };
    expect(body.to).toEqual(['x@y.co']);
  });
  it('builds readable messages', () => {
    expect(
      adminRsvpEmail({
        invitation_title: 'Sofia',
        respondent_name: 'Ana',
        attendance: 'accept',
        attendee_count: 2,
        updated: true,
      }).subject,
    ).toBe('Updated RSVP: Ana - Sofia');
  });
});

// ---------------------------------------------------------------------------
// Edge function handler (with a mocked service-role RPC)
// ---------------------------------------------------------------------------
function setup(
  over: Partial<HandlerDeps> = {},
  rpcImpl?: (fn: string, args: Record<string, unknown>) => unknown,
) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const rpc = vi.fn(async (fn: string, args: Record<string, unknown>) => {
    calls.push({ fn, args });
    if (rpcImpl) return { data: rpcImpl(fn, args), error: null };
    if (fn === 'rsvp_rate_hit') return { data: true, error: null };
    if (fn === 'rsvp_submit_core')
      return {
        data: {
          ok: true,
          updated: false,
          attendance: 'accept',
          attendee_count: 1,
          admin_emails: ['admin@x.co'],
          invitation_title: 'T',
          respondent_name: 'Ana',
        },
        error: null,
      };
    if (fn === 'rsvp_lookup_core') return { data: { ok: true, guest: null, response: null }, error: null };
    return { data: null, error: null };
  });
  const fetchImpl = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
  const handle = createHandler({
    rpc,
    isAdmin: async (a) => a === 'Bearer admin',
    env: {
      ipSalt: 'salt',
      resendApiKey: undefined,
      emailFrom: undefined,
      allowedOrigins: ['https://ok.test'],
    },
    fetchImpl,
    now: () => 10_000_000,
    ...over,
  });
  return { handle, calls, fetchImpl };
}
const req = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://fn.test/submit-rsvp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://ok.test',
      'x-forwarded-for': '9.9.9.9',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const submit = {
  action: 'submit',
  slug: 'abc-def',
  started_at: 10_000_000 - 5000,
  name: 'Ana',
  attendance: 'accept',
  attendee_count: 1,
  consent: true,
};

describe('submit-rsvp handler', () => {
  it('answers CORS preflight only for allowed origins', async () => {
    const { handle } = setup();
    const ok = await handle(
      new Request('https://fn.test', { method: 'OPTIONS', headers: { origin: 'https://ok.test' } }),
    );
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://ok.test');
    const bad = await handle(req(submit, { origin: 'https://evil.test' }));
    expect(bad.status).toBe(403);
  });
  it('rejects malformed JSON and invalid shapes generically', async () => {
    const { handle } = setup();
    expect((await handle(req('{nope'))).status).toBe(400);
    const r = await handle(req({ ...submit, attendee_count: 'lots' }));
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ ok: false, error: 'BAD_REQUEST' });
  });
  it('hashes the IP (never sends it raw) and applies DB rate limits', async () => {
    const { handle, calls } = setup();
    const r = await handle(req(submit));
    expect(r.status).toBe(200);
    const rate = calls.filter((c) => c.fn === 'rsvp_rate_hit');
    expect(rate).toHaveLength(2);
    expect(JSON.stringify(calls)).not.toContain('9.9.9.9');
    const core = calls.find((c) => c.fn === 'rsvp_submit_core')!;
    expect((core.args.p as Record<string, unknown>).ip_hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it('returns 429 when the DB window is full', async () => {
    const { handle, calls } = setup({}, (fn) => (fn === 'rsvp_rate_hit' ? false : null));
    const r = await handle(req(submit));
    expect(r.status).toBe(429);
    expect(calls.some((c) => c.fn === 'rsvp_submit_core')).toBe(false);
  });
  it('honeypot: fake success, nothing stored', async () => {
    const { handle, calls } = setup();
    const r = await handle(req({ ...submit, website: 'spam' }));
    expect(r.status).toBe(200);
    expect(calls.some((c) => c.fn === 'rsvp_submit_core')).toBe(false);
  });
  it('too-fast submissions are refused', async () => {
    const { handle } = setup();
    const r = await handle(req({ ...submit, started_at: 10_000_000 - 100 }));
    expect(await r.json()).toMatchObject({ error: 'TOO_FAST' });
  });
  it('maps core errors without leaking data', async () => {
    const { handle } = setup({}, (fn) =>
      fn === 'rsvp_rate_hit' ? true : { ok: false, error: 'TOO_MANY', max: 2, admin_emails: ['secret@x.co'] },
    );
    const r = await handle(req(submit));
    expect(r.status).toBe(422);
    const j = await r.json();
    expect(j).toMatchObject({ error: 'TOO_MANY', max: 2 });
    expect(JSON.stringify(j)).not.toContain('secret');
  });
  it('never returns admin emails on success', async () => {
    const { handle } = setup();
    const j = await (await handle(req(submit))).json();
    expect(JSON.stringify(j)).not.toContain('admin@x.co');
  });
  it('refuses to run without the IP salt secret', async () => {
    const { handle } = setup({
      env: {
        ipSalt: undefined,
        resendApiKey: undefined,
        emailFrom: undefined,
        allowedOrigins: ['https://ok.test'],
      },
    });
    expect((await handle(req(submit))).status).toBe(503);
  });
  it('config action requires an admin token', async () => {
    const { handle } = setup();
    expect((await handle(req({ action: 'config' }))).status).toBe(403);
    const ok = await handle(req({ action: 'config' }, { authorization: 'Bearer admin' }));
    expect(await ok.json()).toMatchObject({ ok: true, email: { configured: false } });
  });
  it('sends emails only when configured', async () => {
    const off = setup();
    await off.handle(req(submit));
    expect(off.fetchImpl).not.toHaveBeenCalled();
    const on = setup({
      env: { ipSalt: 's', resendApiKey: 'k', emailFrom: 'r@x.co', allowedOrigins: ['https://ok.test'] },
    });
    await on.handle(req(submit));
    expect(on.fetchImpl).toHaveBeenCalledTimes(1);
  });
  it('lookup passes a hashed device token', async () => {
    const { handle, calls } = setup();
    await handle(req({ action: 'lookup', slug: 'abc-def', device_token: 'a'.repeat(32) }));
    const core = calls.find((c) => c.fn === 'rsvp_lookup_core')!;
    expect((core.args.p as Record<string, unknown>).device_hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

// ---------------------------------------------------------------------------
// M7: private invitation content + wishes through the same function
// ---------------------------------------------------------------------------
describe('submit-rsvp handler: invitation + wish actions', () => {
  const inv = { id: 'i1', slug: 'abc-def', title: 'Private party', invitation_sections: [] };
  const impl = (core: Record<string, unknown>) => (fn: string) => (fn === 'rsvp_rate_hit' ? true : core);

  it('returns private content only when the core accepts the code (code is upper-cased)', async () => {
    const { handle, calls } = setup(
      {},
      impl({ ok: true, invitation: inv, guest: { name: 'Ben' }, wishes: [] }),
    );
    const r = await handle(req({ action: 'invitation', slug: 'abc-def', code: 'ab12cd34' }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({
      ok: true,
      invitation: { title: 'Private party' },
      guest: { name: 'Ben' },
    });
    const core = calls.find((c) => c.fn === 'get_invitation_for_guest_core')!;
    expect(core.args).toEqual({ p_slug: 'abc-def', p_code: 'AB12CD34' });
    // page views use their own bucket, not the hourly RSVP budget
    expect(calls.filter((c) => c.fn === 'rsvp_rate_hit')).toHaveLength(1);
  });

  it('maps CODE_REQUIRED / INVALID_CODE to 403 without leaking content', async () => {
    for (const error of ['CODE_REQUIRED', 'INVALID_CODE']) {
      const { handle } = setup({}, impl({ ok: false, error }));
      const r = await handle(req({ action: 'invitation', slug: 'abc-def' }));
      expect(r.status).toBe(403);
      const j = (await r.json()) as Record<string, unknown>;
      expect(j).toMatchObject({ ok: false, error });
      expect(j.invitation).toBeUndefined();
    }
  });

  it('rate limits private page loads', async () => {
    const { handle, calls } = setup({}, (fn) => (fn === 'rsvp_rate_hit' ? false : { ok: true }));
    const r = await handle(req({ action: 'invitation', slug: 'abc-def', code: 'AB12CD34' }));
    expect(r.status).toBe(429);
    expect(calls.some((c) => c.fn === 'get_invitation_for_guest_core')).toBe(false);
  });

  const wish = {
    action: 'wish',
    slug: 'abc-def',
    started_at: 10_000_000 - 5000,
    name: 'Ana',
    message: 'Congrats!',
  };

  it('stores a wish as pending with a hashed IP and sanitised text', async () => {
    const { handle, calls } = setup({}, impl({ ok: true, id: 'w1', status: 'pending' }));
    const r = await handle(req({ ...wish, message: '  Congrats!\u202E  ' }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, status: 'pending' });
    const core = calls.find((c) => c.fn === 'wish_submit_core')!;
    const p = core.args.p as Record<string, unknown>;
    expect(p.message).toBe('Congrats!');
    expect(p.ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(calls)).not.toContain('9.9.9.9');
  });

  it('honeypot and too-fast wishes are never stored', async () => {
    const { handle, calls } = setup({}, impl({ ok: true }));
    expect((await handle(req({ ...wish, website: 'http://spam' }))).status).toBe(200);
    expect((await handle(req({ ...wish, started_at: 10_000_000 - 100 }))).status).toBe(429);
    expect(calls.some((c) => c.fn === 'wish_submit_core')).toBe(false);
  });

  it('rejects empty or oversized wishes', async () => {
    const { handle } = setup({}, impl({ ok: true }));
    expect((await handle(req({ ...wish, message: '   ' }))).status).toBe(422);
    const long = await handle(req({ ...wish, message: 'x'.repeat(2000) }));
    // sanitiser caps to 500 characters (DB limit) instead of failing
    expect(long.status).toBe(200);
  });
});
