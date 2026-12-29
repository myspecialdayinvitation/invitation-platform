import { execSync } from 'node:child_process';

export interface LocalSupabaseEnv {
  API_URL: string;
  ANON_KEY: string;
  SERVICE_ROLE_KEY: string;
  MAILPIT_URL: string;
}

let cached: LocalSupabaseEnv | null = null;

/** Reads connection details of the LOCAL Supabase stack. Refuses anything non-local. */
export function localSupabaseEnv(): LocalSupabaseEnv {
  if (cached) return cached;
  let out: string;
  try {
    out = execSync('npx --no-install supabase status -o env', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    throw new Error('Local Supabase is not running. Start it with: npx supabase start');
  }
  const env: Record<string, string> = {};
  for (const line of out.split('\n')) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m && m[1] && m[2] !== undefined) env[m[1]] = m[2];
  }
  const api = env.API_URL ?? '';
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(api)) {
    throw new Error(`Refusing to run e2e tests against a non-local Supabase (${api || 'unknown'})`);
  }
  cached = {
    API_URL: api,
    ANON_KEY: env.ANON_KEY ?? '',
    SERVICE_ROLE_KEY: env.SERVICE_ROLE_KEY ?? '',
    MAILPIT_URL: env.MAILPIT_URL ?? env.INBUCKET_URL ?? 'http://127.0.0.1:54324',
  };
  return cached;
}

export const DB_CONTAINER = process.env.SUPABASE_DB_CONTAINER ?? 'supabase_db_invitation-platform';

/** Run SQL as postgres in the local DB container and return tuples-only output. */
export function sql(query: string): string {
  return execSync(
    `docker exec -i ${DB_CONTAINER} psql -U postgres -d postgres -X -q -t -A -v ON_ERROR_STOP=1`,
    {
      input: query,
      encoding: 'utf8',
    },
  ).trim();
}

async function adminFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const { API_URL, SERVICE_ROLE_KEY } = localSupabaseEnv();
  return fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
}

/** Delete (if present) then create a confirmed user with a password. */
export async function recreateUser(email: string, password: string, role: 'admin' | 'viewer'): Promise<void> {
  sql(`delete from auth.users where lower(email) = lower('${email}');`);
  const res = await adminFetch('/auth/v1/admin/users', {
    method: 'POST',
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!res.ok) throw new Error(`Could not create ${email}: ${res.status} ${await res.text()}`);
  sql(`update public.profiles set role = '${role}' where lower(email) = lower('${email}');`);
}

/** Send a Supabase invite email (local Mailpit) - mirrors the production admin invite. */
export async function inviteUser(email: string, redirectTo: string): Promise<void> {
  sql(`delete from auth.users where lower(email) = lower('${email}');`);
  const res = await adminFetch(`/auth/v1/invite?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: 'POST',
    body: JSON.stringify({ email, data: {} }),
  });
  if (!res.ok) throw new Error(`Invite failed: ${res.status} ${await res.text()}`);
}

interface MailpitSummary {
  ID: string;
  To: { Address: string }[];
  Subject: string;
  Created: string;
}

export async function clearMailbox(email: string): Promise<void> {
  const { MAILPIT_URL } = localSupabaseEnv();
  await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`, {
    method: 'DELETE',
  });
}

/** Poll Mailpit for the newest email to `email` and return the first Supabase verify link. */
export async function waitForAuthLink(email: string, timeoutMs = 15_000): Promise<string> {
  const { MAILPIT_URL } = localSupabaseEnv();
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`,
    );
    if (res.ok) {
      const body = (await res.json()) as { messages?: MailpitSummary[] };
      const msg = body.messages?.[0];
      if (msg) {
        const full = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${msg.ID}`)).json()) as {
          Text?: string;
          HTML?: string;
        };
        const text = `${full.Text ?? ''}\n${(full.HTML ?? '').replace(/&amp;/g, '&')}`;
        const link = text.match(/https?:\/\/[^\s"'<>]+\/auth\/v1\/verify\?[^\s"'<>)\]]+/)?.[0];
        if (link) return link;
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No auth email for ${email} arrived within ${timeoutMs}ms`);
}

/** Deletes objects from the local `media` bucket (service role). */
export async function removeStorageObjects(keys: string[]): Promise<void> {
  if (!keys.length) return;
  await adminFetch('/storage/v1/object/media', {
    method: 'DELETE',
    body: JSON.stringify({ prefixes: keys }),
  });
}

/** Calls the local submit-rsvp Edge Function directly (as an anonymous guest would). */
export async function callRsvpFunction(
  body: Record<string, unknown>,
): Promise<{ status: number; json: Record<string, unknown> }> {
  const { API_URL, ANON_KEY } = localSupabaseEnv();
  const res = await fetch(`${API_URL}/functions/v1/submit-rsvp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

/** Anonymous REST call (what anyone with the public anon key can do). */
export async function anonRest(path: string): Promise<{ status: number; text: string }> {
  const { API_URL, ANON_KEY } = localSupabaseEnv();
  const res = await fetch(`${API_URL}/rest/v1/${path}`, {
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
  });
  return { status: res.status, text: await res.text() };
}
