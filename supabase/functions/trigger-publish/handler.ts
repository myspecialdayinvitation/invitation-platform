/**
 * trigger-publish request handler (runtime independent, unit-tested with Vitest).
 *
 * POST {action: 'dispatch' | 'status', slug?, reason?}   (admin JWT required)
 *
 * Link previews (Open Graph tags) are pre-rendered into static pages by the
 * GitHub Pages workflow. This function asks GitHub to rebuild right away by
 * sending a `repository_dispatch` (event type "publish") - ONLY when the
 * secret GITHUB_DISPATCH_TOKEN is configured. Without it, it honestly answers
 * {configured:false}; the scheduled rebuild (every ~30 min) still refreshes
 * previews. Dispatches are debounced (one per DEBOUNCE_SECONDS) and every
 * request is logged in site_rebuild_requests.
 */
export const DEBOUNCE_SECONDS = 120;
export const DEFAULT_REPO = 'myspecialdayinvitation/invitation-platform';
export const DEFAULT_ALLOWED_ORIGINS = [
  'https://myspecialdayinvitation.github.io',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:4173',
];

export type Outcome = 'dispatched' | 'debounced' | 'not_configured' | 'failed';

export interface RebuildLogRow {
  requested_by: string | null;
  slug: string | null;
  reason: string | null;
  outcome: Outcome;
  detail: string | null;
}

export interface PublishDeps {
  /** returns the admin's user id for a valid admin bearer token, else null */
  verifyAdmin: (authorization: string) => Promise<string | null>;
  /** requested_at (ISO) of the most recent successful dispatch, or null */
  lastDispatchAt: () => Promise<string | null>;
  record: (row: RebuildLogRow) => Promise<void>;
  env: { githubToken: string | undefined; repo: string; allowedOrigins: string[] };
  fetchImpl: typeof fetch;
  now?: () => number;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const REASONS = new Set(['publish', 'unpublish', 'update', 'archive', 'trash', 'restore', 'manual']);

function cors(origin: string | null, allowed: string[]): Record<string, string> {
  const h: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && allowed.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

export function createPublishHandler(deps: PublishDeps) {
  const now = deps.now ?? (() => Date.now());
  const log = deps.log ?? (() => {});

  return async function handle(req: Request): Promise<Response> {
    const origin = req.headers.get('origin');
    const headers = {
      ...cors(origin, deps.env.allowedOrigins),
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    };
    const json = (status: number, body: Record<string, unknown>) =>
      new Response(JSON.stringify(body), { status, headers });

    if (req.method === 'OPTIONS') return new Response('ok', { headers });
    if (req.method !== 'POST') return json(405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
    if (origin && !deps.env.allowedOrigins.includes(origin))
      return json(403, { ok: false, error: 'FORBIDDEN' });

    const auth = req.headers.get('authorization') ?? '';
    const userId = auth ? await deps.verifyAdmin(auth) : null;
    if (!userId) return json(403, { ok: false, error: 'FORBIDDEN' });

    let body: Record<string, unknown>;
    try {
      const text = await req.text();
      if (text.length > 2000) return json(400, { ok: false, error: 'BAD_REQUEST' });
      body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Error('not an object');
    } catch {
      return json(400, { ok: false, error: 'BAD_REQUEST' });
    }
    const action = body.action === 'status' ? 'status' : 'dispatch';
    const slug =
      typeof body.slug === 'string' && SLUG.test(body.slug) && body.slug.length <= 100 ? body.slug : null;
    const reason = typeof body.reason === 'string' && REASONS.has(body.reason) ? body.reason : 'manual';
    const configured = !!deps.env.githubToken;

    const last = await deps.lastDispatchAt();
    const lastMs = last ? Date.parse(last) : NaN;
    const nextAllowedMs = Number.isFinite(lastMs) ? lastMs + DEBOUNCE_SECONDS * 1000 : 0;

    if (action === 'status') {
      return json(200, { ok: true, configured, last_dispatch_at: last, repo: deps.env.repo });
    }

    if (!configured) {
      await deps.record({ requested_by: userId, slug, reason, outcome: 'not_configured', detail: null });
      return json(200, { ok: true, configured: false, dispatched: false });
    }

    const t = now();
    if (t < nextAllowedMs) {
      await deps.record({ requested_by: userId, slug, reason, outcome: 'debounced', detail: null });
      return json(200, {
        ok: true,
        configured: true,
        dispatched: false,
        debounced: true,
        last_dispatch_at: last,
        next_allowed_at: new Date(nextAllowedMs).toISOString(),
      });
    }

    try {
      const res = await deps.fetchImpl(`https://api.github.com/repos/${deps.env.repo}/dispatches`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${deps.env.githubToken}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'invitation-platform-trigger-publish',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ event_type: 'publish', client_payload: { slug, reason } }),
      });
      if (res.status !== 204 && !res.ok) {
        const detail = `GitHub responded ${res.status}`;
        log('dispatch failed', { status: res.status });
        await deps.record({ requested_by: userId, slug, reason, outcome: 'failed', detail });
        return json(502, {
          ok: false,
          configured: true,
          dispatched: false,
          error: 'DISPATCH_FAILED',
          detail,
        });
      }
    } catch (e) {
      log('dispatch error', { error: String(e) });
      await deps.record({ requested_by: userId, slug, reason, outcome: 'failed', detail: 'network error' });
      return json(502, { ok: false, configured: true, dispatched: false, error: 'DISPATCH_FAILED' });
    }
    await deps.record({ requested_by: userId, slug, reason, outcome: 'dispatched', detail: null });
    return json(200, {
      ok: true,
      configured: true,
      dispatched: true,
      requested_at: new Date(t).toISOString(),
    });
  };
}
