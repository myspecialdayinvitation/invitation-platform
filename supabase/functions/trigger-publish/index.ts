// Supabase Edge Function: trigger-publish (verify_jwt = false; the handler
// verifies the caller is an active admin itself).
// Secrets: GITHUB_DISPATCH_TOKEN (optional; fine-grained token with
// "Contents: read and write" on the repository), GITHUB_REPOSITORY (optional,
// defaults to myspecialdayinvitation/invitation-platform).
import { createClient } from '@supabase/supabase-js';
import { createPublishHandler, DEFAULT_ALLOWED_ORIGINS, DEFAULT_REPO } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const extraOrigins = (Deno.env.get('RSVP_ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const handler = createPublishHandler({
  verifyAdmin: async (authorization) => {
    const userClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
    const token = authorization.replace(/^Bearer\s+/i, '');
    const { data: u, error: uErr } = await userClient.auth.getUser(token);
    if (uErr || !u.user) return null;
    const { data, error } = await userClient.rpc('is_admin');
    return !error && data === true ? u.user.id : null;
  },
  lastDispatchAt: async () => {
    const { data } = await admin
      .from('site_rebuild_requests')
      .select('requested_at')
      .eq('outcome', 'dispatched')
      .order('requested_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return (data?.requested_at as string | undefined) ?? null;
  },
  record: async (row) => {
    const { error } = await admin.from('site_rebuild_requests').insert(row);
    if (error)
      console.log(JSON.stringify({ fn: 'trigger-publish', msg: 'log insert failed', error: error.message }));
  },
  env: {
    githubToken: Deno.env.get('GITHUB_DISPATCH_TOKEN') || undefined,
    repo: Deno.env.get('GITHUB_REPOSITORY') || DEFAULT_REPO,
    allowedOrigins: [...DEFAULT_ALLOWED_ORIGINS, ...extraOrigins],
  },
  fetchImpl: fetch,
  log: (msg, extra) => console.log(JSON.stringify({ fn: 'trigger-publish', msg, ...(extra ?? {}) })),
});

Deno.serve(handler);
