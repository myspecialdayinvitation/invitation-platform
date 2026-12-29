import { envResult } from '@/lib/env';
import { requireSupabase } from '@/lib/supabase';
import type { Json } from '@/lib/database.types';
import type { RsvpSettings } from '@/features/invitations/model';
import {
  lookupSchema,
  RsvpError,
  toSubmitFields,
  type RsvpClient,
  type RsvpErrorCode,
  type RsvpLookup,
} from '@/features/rsvp/model';

const GENERIC = 'Something went wrong. Please try again.';

function deviceToken(slug: string): string {
  const key = `msd-rsvp-device:${slug}`;
  try {
    let t = localStorage.getItem(key);
    if (!t || !/^[A-Za-z0-9_-]{16,128}$/.test(t)) {
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      t = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(key, t);
    }
    return t;
  } catch {
    // storage blocked (private mode): a per-page token still dedupes retries
    return [...crypto.getRandomValues(new Uint8Array(24))]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
}

/** POST to the public submit-rsvp Edge Function (also serves private invitations and wishes). */
export async function callPublicFunction(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!envResult.ok) throw new RsvpError('NOT_CONFIGURED', 'RSVP is not available right now.');
  const { VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY } = envResult.env;
  let res: Response;
  try {
    res = await fetch(`${VITE_SUPABASE_URL.replace(/\/$/, '')}/functions/v1/submit-rsvp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: VITE_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${VITE_SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new RsvpError('NETWORK', 'Cannot reach the server. Check your connection and try again.');
  }
  let json: Record<string, unknown> = {};
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok || json.ok !== true) {
    throw new RsvpError(
      (typeof json.error === 'string' ? json.error : 'SERVER_ERROR') as RsvpErrorCode,
      typeof json.message === 'string' ? json.message : GENERIC,
      typeof json.field === 'string' ? json.field : undefined,
      typeof json.max === 'number' ? json.max : undefined,
    );
  }
  return json;
}

/** Live client used on /invite/:slug - talks to the submit-rsvp Edge Function. */
export function createPublicRsvpClient(
  slug: string,
  code: string | null,
  settings: RsvpSettings,
): RsvpClient {
  const token = deviceToken(slug);
  return {
    mode: 'live',
    code,
    async lookup(): Promise<RsvpLookup> {
      const json = await callPublicFunction({
        action: 'lookup',
        slug,
        code: code || null,
        device_token: token,
      });
      const parsed = lookupSchema.safeParse(json);
      return parsed.success ? parsed.data : { guest: null, response: null };
    },
    async submit(values, startedAt) {
      const json = await callPublicFunction({
        action: 'submit',
        slug,
        code: code || null,
        device_token: token,
        started_at: startedAt,
        website: '',
        ...toSubmitFields(values, settings),
      });
      return { updated: json.updated === true };
    },
  };
}

const TEST_ERRORS: Partial<Record<RsvpErrorCode, string>> = {
  DISABLED: 'RSVPs are turned off for this invitation (step 5).',
  CODE_REQUIRED: 'This invitation requires a guest code. Enter one from the guest list.',
  INVALID_CODE: 'That guest code does not belong to this invitation.',
  TOO_MANY: 'That is more guests than allowed.',
  INVALID: 'Some answers are missing or not valid.',
  CONSENT_REQUIRED: 'Please tick the privacy notice box.',
  NOT_FOUND: 'Save the invitation first.',
};

function testError(d: Record<string, unknown>): RsvpError {
  const code = (typeof d.error === 'string' ? d.error : 'SERVER_ERROR') as RsvpErrorCode;
  return new RsvpError(
    code,
    TEST_ERRORS[code] ?? GENERIC,
    typeof d.field === 'string' ? d.field : undefined,
    typeof d.max === 'number' ? d.max : undefined,
  );
}

/**
 * Wizard "Test RSVP": same database rules (works on drafts too), saved with
 * is_test = true, excluded from all statistics and clearable.
 */
export function createTestRsvpClient(
  invitationId: string,
  code: string | null,
  settings: RsvpSettings,
): RsvpClient {
  return {
    mode: 'test',
    code,
    async lookup() {
      if (!code) return { guest: null, response: null };
      const { data, error } = await requireSupabase().rpc('lookup_test_rsvp', {
        p_invitation_id: invitationId,
        p_code: code,
      });
      if (error) throw new RsvpError('SERVER_ERROR', error.message);
      const d = (data ?? {}) as Record<string, unknown>;
      if (d.ok !== true) throw testError(d);
      const parsed = lookupSchema.safeParse(d);
      return parsed.success ? parsed.data : { guest: null, response: null };
    },
    async submit(values) {
      const { data, error } = await requireSupabase().rpc('submit_test_rsvp', {
        p_invitation_id: invitationId,
        p: { code: code || null, ...toSubmitFields(values, settings) } as unknown as NonNullable<Json>,
      });
      if (error) throw new RsvpError('SERVER_ERROR', error.message);
      const d = (data ?? {}) as Record<string, unknown>;
      if (d.ok !== true) throw testError(d);
      return { updated: d.updated === true };
    },
  };
}

export async function clearTestRsvps(invitationId: string): Promise<number> {
  const { data, error } = await requireSupabase().rpc('clear_test_rsvps', { p_invitation_id: invitationId });
  if (error) throw error;
  return data ?? 0;
}

export async function countTestRsvps(invitationId: string): Promise<number> {
  const { count, error } = await requireSupabase()
    .from('rsvp_responses')
    .select('id', { count: 'exact', head: true })
    .eq('invitation_id', invitationId)
    .eq('is_test', true);
  if (error) throw error;
  return count ?? 0;
}

export interface EmailConfigStatus {
  configured: boolean;
  api_key_set: boolean;
  sender_set: boolean;
}

/** Admin-only: which optional integrations are configured in the Edge Function. */
export async function fetchIntegrationStatus(): Promise<{ email: EmailConfigStatus; reachable: boolean }> {
  try {
    const { data, error } = await requireSupabase().functions.invoke('submit-rsvp', {
      body: { action: 'config' },
    });
    if (error || !data?.ok)
      return { email: { configured: false, api_key_set: false, sender_set: false }, reachable: false };
    return { email: data.email as EmailConfigStatus, reachable: true };
  } catch {
    return { email: { configured: false, api_key_set: false, sender_set: false }, reachable: false };
  }
}
