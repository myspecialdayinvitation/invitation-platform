/**
 * Pure RSVP logic shared by the `submit-rsvp` Edge Function (Deno) and the
 * unit tests (Vitest, Node). No Deno / browser globals here.
 *
 * The database function `rsvp_submit_core()` is the authority for business
 * rules (published, deadline, guest code, limits, duplicates). This module
 * validates and sanitises the request shape before it gets there, and holds
 * the anti-abuse helpers (honeypot, fill time, in-memory burst limiter).
 */
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Limits (keep in sync with the DB constraints)
// ---------------------------------------------------------------------------
export const RSVP_LIMITS = {
  name: 200,
  email: 200,
  phone: 30,
  companion: 120,
  companions: 49,
  meal: 200,
  dietary: 500,
  requests: 2000,
  message: 2000,
  answer: 500,
  answers: 20,
  maxAttendees: 50,
} as const;

/** Submissions faster than this (since the form was shown) are treated as bots. */
export const MIN_FILL_MS = 2500;

// Control characters except TAB (\x09) and LF (\x0A).
const CONTROL_CHARS =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000B\u000C\u000D\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2066-\u2069\uFEFF]/g;

/** Trim, drop control / bidi-override characters, cap length. */
export function sanitizeText(input: unknown, max: number): string {
  if (typeof input !== 'string') return '';
  return input.replace(/\r\n?/g, '\n').replace(CONTROL_CHARS, '').trim().slice(0, max).trim();
}

const text = (max: number) =>
  z
    .unknown()
    .transform((v) => sanitizeText(v, max))
    .optional()
    .transform((v) => v ?? '');

const GUEST_CODE = /^[A-Za-z0-9]{4,16}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DEVICE_TOKEN = /^[A-Za-z0-9_-]{16,128}$/;

export const lookupRequestSchema = z.object({
  action: z.literal('lookup'),
  slug: z.string().regex(SLUG).max(80),
  code: z.string().regex(GUEST_CODE).optional().nullable(),
  device_token: z.string().regex(DEVICE_TOKEN).optional().nullable(),
});

export const submitRequestSchema = z.object({
  action: z.literal('submit'),
  slug: z.string().regex(SLUG).max(80),
  code: z.string().regex(GUEST_CODE).optional().nullable(),
  device_token: z.string().regex(DEVICE_TOKEN).optional().nullable(),
  /** ms epoch when the form was rendered (fill-time check) */
  started_at: z.number().int().positive(),
  /** honeypot: must stay empty */
  website: z.string().max(500).optional().nullable(),
  name: text(RSVP_LIMITS.name),
  email: text(RSVP_LIMITS.email),
  phone: text(RSVP_LIMITS.phone),
  attendance: z.enum(['accept', 'decline', 'maybe']),
  attendee_count: z.number().int().min(0).max(RSVP_LIMITS.maxAttendees),
  companions: z
    .array(z.unknown())
    .max(RSVP_LIMITS.companions)
    .optional()
    .transform((a) => (a ?? []).map((c) => sanitizeText(c, RSVP_LIMITS.companion)).filter(Boolean)),
  meal: text(RSVP_LIMITS.meal),
  dietary: text(RSVP_LIMITS.dietary),
  requests: text(RSVP_LIMITS.requests),
  message: text(RSVP_LIMITS.message),
  answers: z
    .record(z.string().max(64), z.unknown())
    .optional()
    .transform((a) => {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(a ?? {}).slice(0, RSVP_LIMITS.answers)) {
        const s = sanitizeText(typeof v === 'boolean' ? (v ? 'yes' : 'no') : v, RSVP_LIMITS.answer);
        if (s) out[k] = s;
      }
      return out;
    }),
  consent: z.boolean(),
});

export const configRequestSchema = z.object({ action: z.literal('config') });

/** Private invitation content for a guest code (public invitations are read via REST). */
export const invitationRequestSchema = z.object({
  action: z.literal('invitation'),
  slug: z.string().regex(SLUG).max(80),
  code: z.string().regex(GUEST_CODE).optional().nullable(),
});

export const WISH_LIMITS = { name: 80, message: 500 } as const;

/** Guestbook wish (moderated: stored as pending until the host approves it). */
export const wishRequestSchema = z.object({
  action: z.literal('wish'),
  slug: z.string().regex(SLUG).max(80),
  code: z.string().regex(GUEST_CODE).optional().nullable(),
  started_at: z.number().int().positive(),
  website: z.string().max(500).optional().nullable(),
  name: text(WISH_LIMITS.name),
  message: text(WISH_LIMITS.message),
});

export const requestSchema = z.discriminatedUnion('action', [
  lookupRequestSchema,
  submitRequestSchema,
  configRequestSchema,
  invitationRequestSchema,
  wishRequestSchema,
]);

export type WishRequest = z.infer<typeof wishRequestSchema>;

export type SubmitRequest = z.infer<typeof submitRequestSchema>;
export type LookupRequest = z.infer<typeof lookupRequestSchema>;

/** Payload for rsvp_submit_core() (hashes are computed by the caller). */
export function toCorePayload(
  r: SubmitRequest,
  hashes: { ip_hash: string | null; device_hash: string | null },
): Record<string, unknown> {
  return {
    slug: r.slug,
    code: r.code ? r.code.toUpperCase() : null,
    device_hash: hashes.device_hash,
    ip_hash: hashes.ip_hash,
    name: r.name,
    email: r.email || null,
    phone: r.phone || null,
    attendance: r.attendance,
    attendee_count: r.attendance === 'decline' ? 0 : r.attendee_count,
    companions: r.attendance === 'decline' ? [] : r.companions,
    meal: r.meal || null,
    dietary: r.dietary || null,
    requests: r.requests || null,
    message: r.message || null,
    answers: r.answers,
    consent: r.consent,
  };
}

// ---------------------------------------------------------------------------
// Anti-abuse
// ---------------------------------------------------------------------------
export type BotVerdict = 'ok' | 'honeypot' | 'too_fast';

export function botCheck(r: Pick<SubmitRequest, 'website' | 'started_at'>, now: number): BotVerdict {
  if (r.website && r.website.trim() !== '') return 'honeypot';
  if (now - r.started_at < MIN_FILL_MS) return 'too_fast';
  return 'ok';
}

export interface WindowResult {
  allowed: boolean;
  remaining: number;
  /** ms until the oldest hit leaves the window (0 when allowed) */
  retryAfterMs: number;
}

/**
 * Sliding-window decision for a list of previous hit timestamps (ms).
 * Pure: returns the decision and the pruned list to store.
 */
export function slidingWindow(
  hits: readonly number[],
  now: number,
  limit: number,
  windowMs: number,
): WindowResult & { hits: number[] } {
  const recent = hits.filter((t) => t > now - windowMs && t <= now).sort((a, b) => a - b);
  if (recent.length >= limit) {
    const oldest = recent[recent.length - limit] ?? now;
    return { allowed: false, remaining: 0, retryAfterMs: Math.max(0, oldest + windowMs - now), hits: recent };
  }
  const next = [...recent, now];
  return { allowed: true, remaining: limit - next.length, retryAfterMs: 0, hits: next };
}

/** Per-isolate burst limiter (first line of defence before the DB window). */
export class MemoryRateLimiter {
  private readonly store = new Map<string, number[]>();
  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 5000,
  ) {}
  hit(key: string, now: number): WindowResult {
    const r = slidingWindow(this.store.get(key) ?? [], now, this.limit, this.windowMs);
    if (this.store.size >= this.maxKeys && !this.store.has(key)) {
      // drop the oldest key (Map keeps insertion order)
      const first = this.store.keys().next().value;
      if (first !== undefined) this.store.delete(first);
    }
    this.store.set(key, r.hits);
    return { allowed: r.allowed, remaining: r.remaining, retryAfterMs: r.retryAfterMs };
  }
}

/** Client IP from proxy headers (Supabase edge sets x-forwarded-for). */
export function clientIp(headers: Headers): string {
  const cf = headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const xff = headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0]!.trim();
  return headers.get('x-real-ip')?.trim() || 'unknown';
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------------
// Errors (generic, never leak data)
// ---------------------------------------------------------------------------
export type RsvpErrorCode =
  | 'BAD_REQUEST'
  | 'NOT_FOUND'
  | 'DISABLED'
  | 'CLOSED'
  | 'CODE_REQUIRED'
  | 'INVALID_CODE'
  | 'INVALID'
  | 'TOO_MANY'
  | 'CONSENT_REQUIRED'
  | 'TOO_FAST'
  | 'RATE_LIMITED'
  | 'FORBIDDEN'
  | 'NOT_CONFIGURED'
  | 'SERVER_ERROR';

export const ERROR_STATUS: Record<RsvpErrorCode, number> = {
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  DISABLED: 409,
  CLOSED: 409,
  CODE_REQUIRED: 403,
  INVALID_CODE: 403,
  INVALID: 422,
  TOO_MANY: 422,
  CONSENT_REQUIRED: 422,
  TOO_FAST: 429,
  RATE_LIMITED: 429,
  FORBIDDEN: 403,
  NOT_CONFIGURED: 503,
  SERVER_ERROR: 500,
};

export const ERROR_MESSAGES: Record<RsvpErrorCode, string> = {
  BAD_REQUEST: 'Some answers are missing or not valid. Please review the form.',
  NOT_FOUND: 'This invitation is not available.',
  DISABLED: 'RSVPs are not being collected for this invitation.',
  CLOSED: 'The RSVP deadline has passed. Please contact the hosts directly.',
  CODE_REQUIRED: 'Please use the personal invitation link you received to RSVP.',
  INVALID_CODE: 'This personal invitation link is not valid. Please check the link or contact the hosts.',
  INVALID: 'Some answers are missing or not valid. Please review the form.',
  TOO_MANY: 'That is more guests than this invitation allows.',
  CONSENT_REQUIRED: 'Please agree to the privacy notice to send your RSVP.',
  TOO_FAST: 'Please take a moment to review your answers, then send again.',
  RATE_LIMITED: 'Too many attempts. Please wait a few minutes and try again.',
  FORBIDDEN: 'Not allowed.',
  NOT_CONFIGURED: 'RSVP is temporarily unavailable. Please try again later.',
  SERVER_ERROR: 'Something went wrong. Please try again.',
};

export function isRsvpErrorCode(v: unknown): v is RsvpErrorCode {
  return typeof v === 'string' && v in ERROR_STATUS;
}
