// Supabase Edge Function: submit-rsvp (public, verify_jwt = false).
// All validation happens in handler.ts + the rsvp_submit_core() database
// function. The service-role key is provided by the platform at runtime and
// never leaves this function.
import { createClient } from '@supabase/supabase-js';
import { createHandler, DEFAULT_ALLOWED_ORIGINS } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const extraOrigins = (Deno.env.get('RSVP_ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

declare const EdgeRuntime: { waitUntil?: (p: Promise<unknown>) => void } | undefined;

const handler = createHandler({
  rpc: async (fn, args) => {
    const { data, error } = await admin.rpc(fn, args);
    return { data, error: error ? { message: error.message } : null };
  },
  isAdmin: async (authorization) => {
    const userClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
    const { data, error } = await userClient.rpc('is_admin');
    return !error && data === true;
  },
  env: {
    ipSalt: Deno.env.get('RSVP_IP_SALT'),
    resendApiKey: Deno.env.get('RESEND_API_KEY'),
    emailFrom: Deno.env.get('RSVP_EMAIL_FROM'),
    allowedOrigins: [...DEFAULT_ALLOWED_ORIGINS, ...extraOrigins],
  },
  fetchImpl: fetch,
  // optional override (local e2e runs many requests from one IP)
  burstLimit: Number(Deno.env.get('RSVP_BURST_LIMIT')) || undefined,
  log: (msg, extra) => console.log(JSON.stringify({ fn: 'submit-rsvp', msg, ...(extra ?? {}) })),
  waitUntil:
    typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil
      ? (p) => EdgeRuntime!.waitUntil!(p)
      : undefined,
});

Deno.serve(handler);
