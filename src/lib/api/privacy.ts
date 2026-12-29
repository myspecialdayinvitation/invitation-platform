import { requireSupabase } from '@/lib/supabase';

/** Data-subject requests and retention (Philippine Data Privacy Act, RA 10173). */

export async function exportGuestPersonalData(guestId: string): Promise<Record<string, unknown>> {
  const sb = requireSupabase();
  const [guest, responses, wishes] = await Promise.all([
    sb.from('guests').select('*, invitation:invitations(title, slug)').eq('id', guestId).maybeSingle(),
    sb.from('rsvp_responses').select('*').eq('guest_id', guestId),
    sb.from('wishes').select('id, name, message, status, created_at').eq('guest_id', guestId),
  ]);
  for (const r of [guest, responses, wishes]) if (r.error) throw r.error;
  if (!guest.data) throw new Error('Guest not found.');
  const strip = (r: Record<string, unknown>) => {
    // internal anti-abuse hashes are not personal data the guest can use; keep the export readable
    const { ip_hash: _i, device_hash: _d, email_norm: _e, phone_norm: _p, ...rest } = r;
    return rest;
  };
  return {
    format: 'guest-personal-data',
    exported_at: new Date().toISOString(),
    notice:
      'Personal data held about this guest by My Special Day for the invitation below (RA 10173 right to access).',
    guest: guest.data,
    rsvp_responses: (responses.data ?? []).map((r) => strip(r as Record<string, unknown>)),
    wishes: wishes.data ?? [],
  };
}

export interface EraseResult {
  guest_deleted: boolean;
  responses_deleted: number;
  wishes_deleted: number;
}

export async function eraseGuestPersonalData(
  target: { guestId: string } | { responseId: string },
): Promise<EraseResult> {
  const { data, error } = await requireSupabase().rpc('erase_guest_data', {
    p_guest_id: 'guestId' in target ? target.guestId : undefined,
    p_response_id: 'responseId' in target ? target.responseId : undefined,
  });
  if (error) throw error;
  return data as unknown as EraseResult;
}

export interface PurgeReport {
  dry_run: boolean;
  days: number;
  invitations: { id: string; title: string; slug: string }[];
  guests: number;
  responses: number;
  wishes: number;
}

export async function purgeGuestData(days: number, dryRun: boolean): Promise<PurgeReport> {
  const { data, error } = await requireSupabase().rpc('purge_guest_pii', { p_days: days, p_dry_run: dryRun });
  if (error) throw error;
  return data as unknown as PurgeReport;
}

export async function getRetentionDays(): Promise<number> {
  const { data, error } = await requireSupabase()
    .from('app_settings')
    .select('value')
    .eq('key', 'guest_data_retention_days')
    .maybeSingle();
  if (error) throw error;
  const n = Number(data?.value ?? 90);
  return Number.isFinite(n) ? n : 90;
}

export async function setRetentionDays(days: number): Promise<void> {
  const { error } = await requireSupabase()
    .from('app_settings')
    .upsert({ key: 'guest_data_retention_days', value: days, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export function downloadJson(data: unknown, filename: string): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
