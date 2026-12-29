/**
 * submit-rsvp request handler, independent of the Deno runtime so it can be
 * unit-tested. `index.ts` wires it to Deno.serve + a service-role client.
 *
 * Actions (POST JSON):
 *   lookup  {slug, code? | device_token?}         -> guest info / previous answer
 *   submit  {slug, code?, device_token?, ...form} -> create or update the response
 *   config  (admin JWT required)                  -> which optional integrations are configured
 *   invitation {slug, code?}                      -> private invitation content (valid guest code only)
 *   wish    {slug, code?, name, message}          -> guestbook wish, stored as pending (moderated)
 */
import {
  botCheck,
  clientIp,
  ERROR_MESSAGES,
  ERROR_STATUS,
  isRsvpErrorCode,
  MemoryRateLimiter,
  requestSchema,
  sha256Hex,
  toCorePayload,
  type RsvpErrorCode,
} from '../_shared/rsvp.ts';
import { adminRsvpEmail, emailConfigured, guestConfirmationEmail, sendEmail } from '../_shared/email.ts';

export interface RpcResult {
  data: unknown;
  error: { message: string } | null;
}

export interface HandlerDeps {
  /** service-role RPC (rsvp_submit_core, rsvp_lookup_core, rsvp_rate_hit) */
  rpc: (fn: string, args: Record<string, unknown>) => Promise<RpcResult>;
  /** true when the bearer token belongs to an active admin */
  isAdmin: (authorization: string) => Promise<boolean>;
  env: {
    ipSalt: string | undefined;
    resendApiKey: string | undefined;
    emailFrom: string | undefined;
    allowedOrigins: string[];
  };
  fetchImpl: typeof fetch;
  now?: () => number;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
  /** keep the isolate alive for background work (EdgeRuntime.waitUntil) */
  waitUntil?: (p: Promise<unknown>) => void;
  /** per-IP requests allowed per 10 s in this isolate (default 6) */
  burstLimit?: number;
}

export const DB_LIMITS = {
  submit: { limit: 8, windowSeconds: 600 },
  lookup: { limit: 30, windowSeconds: 600 },
  ipHourly: { limit: 60, windowSeconds: 3600 },
  /** private page loads (per IP + slug); generous because a venue may share one IP */
  invitation: { limit: 60, windowSeconds: 600 },
  wish: { limit: 5, windowSeconds: 600 },
} as const;

export const DEFAULT_ALLOWED_ORIGINS = [
  'https://myspecialdayinvitation.github.io',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:4173',
];

function corsHeaders(origin: string | null, allowed: string[]): Record<string, string> {
  const h: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && allowed.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

export function createHandler(deps: HandlerDeps) {
  const burst = new MemoryRateLimiter(deps.burstLimit ?? 6, 10_000);
  const now = deps.now ?? (() => Date.now());
  const log = deps.log ?? (() => {});

  return async function handle(req: Request): Promise<Response> {
    const origin = req.headers.get('origin');
    const cors = corsHeaders(origin, deps.env.allowedOrigins);
    const json = (status: number, body: Record<string, unknown>, extra: Record<string, string> = {}) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, ...extra, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    const fail = (
      code: RsvpErrorCode,
      extra: Record<string, unknown> = {},
      headers: Record<string, string> = {},
    ) =>
      json(ERROR_STATUS[code], { ok: false, error: code, message: ERROR_MESSAGES[code], ...extra }, headers);

    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return fail('BAD_REQUEST');
    if (origin && !deps.env.allowedOrigins.includes(origin)) return fail('FORBIDDEN');

    let raw: unknown;
    try {
      const textBody = await req.text();
      if (textBody.length > 32_000) return fail('BAD_REQUEST');
      raw = JSON.parse(textBody);
    } catch {
      return fail('BAD_REQUEST');
    }
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) return fail('BAD_REQUEST');
    const body = parsed.data;

    // ---------------- config (admin only) ----------------
    if (body.action === 'config') {
      const auth = req.headers.get('authorization') ?? '';
      if (!auth || !(await deps.isAdmin(auth))) return fail('FORBIDDEN');
      return json(200, {
        ok: true,
        email: {
          provider: 'resend',
          configured: emailConfigured({ apiKey: deps.env.resendApiKey, from: deps.env.emailFrom }),
          api_key_set: !!deps.env.resendApiKey,
          sender_set: !!deps.env.emailFrom,
        },
        ip_salt_set: !!deps.env.ipSalt,
      });
    }

    if (!deps.env.ipSalt) {
      log('RSVP_IP_SALT is not configured');
      return fail('NOT_CONFIGURED');
    }

    const t = now();
    const ip = clientIp(req.headers);
    const ipHash = await sha256Hex(`${deps.env.ipSalt}|ip|${ip}`);
    if (!burst.hit(ipHash, t).allowed) return fail('RATE_LIMITED', {}, { 'Retry-After': '10' });

    const limit =
      body.action === 'submit'
        ? DB_LIMITS.submit
        : body.action === 'invitation'
          ? DB_LIMITS.invitation
          : body.action === 'wish'
            ? DB_LIMITS.wish
            : DB_LIMITS.lookup;
    const buckets: [string, { limit: number; windowSeconds: number }][] = [
      [`${body.action}:${ipHash}:${body.slug}`, limit],
    ];
    // page views have their own (per slug) bucket and do not use up the RSVP hourly budget
    if (body.action !== 'invitation') buckets.push([`ip:${ipHash}`, DB_LIMITS.ipHourly]);
    for (const [bucket, l] of buckets) {
      const r = await deps.rpc('rsvp_rate_hit', {
        p_bucket: bucket,
        p_limit: l.limit,
        p_window_seconds: l.windowSeconds,
      });
      if (r.error) {
        log('rate limit check failed', { error: r.error.message });
        return fail('SERVER_ERROR');
      }
      if (r.data === false) return fail('RATE_LIMITED', {}, { 'Retry-After': String(l.windowSeconds) });
    }

    // ---------------- private invitation content ----------------
    if (body.action === 'invitation') {
      const r = await deps.rpc('get_invitation_for_guest_core', {
        p_slug: body.slug,
        p_code: body.code ? body.code.toUpperCase() : null,
      });
      if (r.error) {
        log('invitation load failed', { error: r.error.message });
        return fail('SERVER_ERROR');
      }
      const d = (r.data ?? {}) as Record<string, unknown>;
      if (d.ok !== true) return fail(isRsvpErrorCode(d.error) ? d.error : 'SERVER_ERROR');
      return json(200, {
        ok: true,
        invitation: d.invitation,
        guest: d.guest ?? null,
        wishes: d.wishes ?? [],
      });
    }

    // ---------------- wishes (moderated guestbook) ----------------
    if (body.action === 'wish') {
      const verdict = botCheck(body, t);
      if (verdict === 'honeypot') {
        log('honeypot triggered (wish)');
        return json(200, { ok: true, status: 'pending' });
      }
      if (verdict === 'too_fast') return fail('TOO_FAST');
      if (!body.message) return fail('INVALID', { field: 'message' });
      const r = await deps.rpc('wish_submit_core', {
        p: {
          slug: body.slug,
          code: body.code ? body.code.toUpperCase() : null,
          name: body.name || null,
          message: body.message,
          ip_hash: ipHash,
        },
      });
      if (r.error) {
        log('wish failed', { error: r.error.message });
        return fail('SERVER_ERROR');
      }
      const d = (r.data ?? {}) as Record<string, unknown>;
      if (d.ok !== true) {
        const extra: Record<string, unknown> = {};
        if (typeof d.field === 'string') extra.field = d.field;
        return fail(isRsvpErrorCode(d.error) ? d.error : 'SERVER_ERROR', extra);
      }
      return json(200, { ok: true, status: 'pending' });
    }

    const deviceHash = body.device_token
      ? await sha256Hex(`${deps.env.ipSalt}|device|${body.device_token}`)
      : null;

    // ---------------- lookup ----------------
    if (body.action === 'lookup') {
      const r = await deps.rpc('rsvp_lookup_core', {
        p: { slug: body.slug, code: body.code ? body.code.toUpperCase() : null, device_hash: deviceHash },
      });
      if (r.error) {
        log('lookup failed', { error: r.error.message });
        return fail('SERVER_ERROR');
      }
      const d = (r.data ?? {}) as Record<string, unknown>;
      if (d.ok !== true) return fail(isRsvpErrorCode(d.error) ? d.error : 'SERVER_ERROR');
      return json(200, { ok: true, guest: d.guest ?? null, response: d.response ?? null });
    }

    // ---------------- submit ----------------
    const verdict = botCheck(body, t);
    if (verdict === 'honeypot') {
      // Pretend success so bots learn nothing; nothing is stored.
      log('honeypot triggered');
      return json(200, { ok: true, updated: false });
    }
    if (verdict === 'too_fast') return fail('TOO_FAST');

    const r = await deps.rpc('rsvp_submit_core', {
      p: toCorePayload(body, { ip_hash: ipHash, device_hash: deviceHash }),
    });
    if (r.error) {
      log('submit failed', { error: r.error.message });
      return fail('SERVER_ERROR');
    }
    const d = (r.data ?? {}) as Record<string, unknown>;
    if (d.ok !== true) {
      const code = isRsvpErrorCode(d.error) ? d.error : 'SERVER_ERROR';
      const extra: Record<string, unknown> = {};
      if (typeof d.field === 'string') extra.field = d.field;
      if (typeof d.max === 'number') extra.max = d.max;
      return fail(code, extra);
    }

    // Optional emails (never block or fail the RSVP)
    const cfg = { apiKey: deps.env.resendApiKey, from: deps.env.emailFrom };
    if (emailConfigured(cfg)) {
      const summary = {
        invitation_title: String(d.invitation_title ?? ''),
        respondent_name: String(d.respondent_name ?? ''),
        attendance: String(d.attendance ?? ''),
        attendee_count: Number(d.attendee_count ?? 0),
        updated: d.updated === true,
      };
      const jobs: Promise<unknown>[] = [
        sendEmail(
          cfg,
          {
            to: Array.isArray(d.admin_emails) ? (d.admin_emails as string[]) : [],
            ...adminRsvpEmail(summary),
          },
          deps.fetchImpl,
        ),
      ];
      if (
        d.email_guest_confirmation === true &&
        typeof d.respondent_email === 'string' &&
        d.respondent_email
      ) {
        jobs.push(
          sendEmail(cfg, { to: [d.respondent_email], ...guestConfirmationEmail(summary) }, deps.fetchImpl),
        );
      }
      const all = Promise.allSettled(jobs).then((rs) =>
        rs.forEach(
          (x) => x.status === 'fulfilled' && log('email', { result: x.value as Record<string, unknown> }),
        ),
      );
      if (deps.waitUntil) deps.waitUntil(all);
      else await all;
    }

    return json(200, {
      ok: true,
      updated: d.updated === true,
      attendance: d.attendance,
      attendee_count: d.attendee_count,
    });
  };
}
