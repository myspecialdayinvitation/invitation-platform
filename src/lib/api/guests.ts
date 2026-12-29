import { requireSupabase } from '@/lib/supabase';
import type { Json, Tables } from '@/lib/database.types';
import type { AttendanceOption } from '@/features/invitations/model';
import { uniqueCodes } from '@/features/guests/codes';
import type { GuestImportRow } from '@/features/guests/csv';

export type GuestRow = Tables<'guests'>;
export type ResponseRow = Tables<'rsvp_responses'>;

export interface GuestWithResponse extends GuestRow {
  response: ResponseRow | null;
}

export type GuestStatus = 'pending' | AttendanceOption;

export function guestStatus(g: GuestWithResponse): GuestStatus {
  return g.response?.attendance ?? 'pending';
}

export interface InvitationOption {
  id: string;
  title: string;
  slug: string;
  status: 'draft' | 'published' | 'archived';
  visibility: 'public' | 'private';
  start_at: string | null;
  time_zone: string;
}

export async function listInvitationOptions(): Promise<InvitationOption[]> {
  const { data, error } = await requireSupabase()
    .from('invitations')
    .select('id, title, slug, status, visibility, event:event_details(start_at, time_zone)')
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []).map((r) => {
    const ev = (Array.isArray(r.event) ? r.event[0] : r.event) as {
      start_at: string | null;
      time_zone: string;
    } | null;
    return {
      id: r.id,
      title: r.title,
      slug: r.slug,
      status: r.status,
      visibility: r.visibility,
      start_at: ev?.start_at ?? null,
      time_zone: ev?.time_zone ?? 'Asia/Manila',
    };
  });
}

export async function getInvitationOption(id: string): Promise<InvitationOption | null> {
  const all = await listInvitationOptions();
  return all.find((i) => i.id === id) ?? null;
}

/** Guests of one invitation, each with its active (non-test) response. */
export async function listGuests(invitationId: string): Promise<GuestWithResponse[]> {
  const sb = requireSupabase();
  const [g, r] = await Promise.all([
    sb.from('guests').select('*').eq('invitation_id', invitationId).order('name').limit(5000),
    sb
      .from('rsvp_responses')
      .select('*')
      .eq('invitation_id', invitationId)
      .is('deleted_at', null)
      .eq('is_test', false)
      .not('guest_id', 'is', null)
      .limit(5000),
  ]);
  if (g.error) throw g.error;
  if (r.error) throw r.error;
  const byGuest = new Map((r.data ?? []).map((x) => [x.guest_id, x]));
  return (g.data ?? []).map((x) => ({ ...x, response: byGuest.get(x.id) ?? null }));
}

/** All active responses (guest-linked and public-link) of an invitation, newest first. */
export async function listResponses(
  invitationId: string | null,
  opts: { includeTest?: boolean; limit?: number } = {},
): Promise<
  (ResponseRow & {
    guest: Pick<GuestRow, 'name' | 'code' | 'table_name'> | null;
    invitation: { title: string } | null;
  })[]
> {
  let q = requireSupabase()
    .from('rsvp_responses')
    .select('*, guest:guests(name, code, table_name), invitation:invitations(title)')
    .is('deleted_at', null)
    .order('submitted_at', { ascending: false })
    .limit(opts.limit ?? 5000);
  if (invitationId) q = q.eq('invitation_id', invitationId);
  if (!opts.includeTest) q = q.eq('is_test', false);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as never;
}

export interface GuestInput {
  name: string;
  email: string | null;
  phone: string | null;
  allowed_seats: number;
  plus_one_allowed: boolean;
  table_name: string | null;
  seat_label: string | null;
  group_name: string | null;
  notes: string | null;
  code?: string;
}

const isUniqueCodeError = (e: { code?: string; message?: string } | null) =>
  !!e && e.code === '23505' && (e.message ?? '').includes('code');

export async function createGuest(invitationId: string, input: GuestInput): Promise<GuestRow> {
  const sb = requireSupabase();
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await sb
      .from('guests')
      .insert({ ...input, invitation_id: invitationId, ...(input.code ? { code: input.code } : {}) })
      .select('*')
      .single();
    if (!error) return data;
    if (!isUniqueCodeError(error) || input.code) throw error;
  }
  throw new Error('Could not generate a unique guest code. Please try again.');
}

export async function updateGuest(id: string, patch: Partial<GuestInput>): Promise<GuestRow> {
  const { data, error } = await requireSupabase()
    .from('guests')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteGuests(ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  const { error, count } = await requireSupabase().from('guests').delete({ count: 'exact' }).in('id', ids);
  if (error) throw error;
  return count ?? 0;
}

/** Bulk insert from CSV. Codes are generated client-side (unique) when missing. */
export async function importGuests(
  invitationId: string,
  rows: GuestImportRow[],
  existingCodes: string[],
): Promise<number> {
  const missing = rows.filter((r) => !r.code).length;
  const fresh = uniqueCodes(missing, [...existingCodes, ...rows.map((r) => r.code ?? '').filter(Boolean)]);
  let k = 0;
  const payload = rows.map((r) => ({ ...r, code: r.code ?? fresh[k++]!, invitation_id: invitationId }));
  let inserted = 0;
  for (let i = 0; i < payload.length; i += 500) {
    const chunk = payload.slice(i, i + 500);
    const { error, count } = await requireSupabase().from('guests').insert(chunk, { count: 'exact' });
    if (error) throw error;
    inserted += count ?? chunk.length;
  }
  return inserted;
}

export async function setCheckIn(id: string, checkedIn: boolean, count: number | null): Promise<GuestRow> {
  const { data, error } = await requireSupabase()
    .from('guests')
    .update({
      checked_in_at: checkedIn ? new Date().toISOString() : null,
      checked_in_count: checkedIn ? count : null,
    })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export interface ManualRsvpInput {
  attendance: AttendanceOption;
  attendee_count: number;
  respondent_name: string;
  respondent_email: string | null;
  respondent_phone: string | null;
  companions: string[];
  meal: string | null;
  dietary: string | null;
  requests: string | null;
  message: string | null;
}

/**
 * Record or edit an RSVP on behalf of a guest (phone call, Messenger…).
 * Saved with source = 'manual'; updates the guest's existing response.
 */
export async function saveManualRsvp(
  invitationId: string,
  guestId: string | null,
  existingId: string | null,
  input: ManualRsvpInput,
): Promise<ResponseRow> {
  const sb = requireSupabase();
  const row = {
    ...input,
    attendee_count: input.attendance === 'decline' ? 0 : Math.max(1, input.attendee_count),
    companions: (input.attendance === 'decline'
      ? []
      : input.companions.filter(Boolean)) as unknown as NonNullable<Json>,
    source: 'manual' as const,
    submitted_at: new Date().toISOString(),
  };
  if (existingId) {
    const { data, error } = await sb
      .from('rsvp_responses')
      .update(row)
      .eq('id', existingId)
      .select('*')
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await sb
    .from('rsvp_responses')
    .insert({ ...row, invitation_id: invitationId, guest_id: guestId })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

/** Soft delete (kept for audit, excluded everywhere). */
export async function deleteResponse(id: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('rsvp_responses')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export interface RsvpStats {
  guests_total: number;
  seats_invited: number;
  guests_responded: number;
  guests_pending: number;
  responses_total: number;
  responses_public: number;
  accepted: number;
  declined: number;
  maybe: number;
  attendees_expected: number;
  attendees_maybe: number;
  checked_in_guests: number;
  checked_in_people: number;
  meals: { label: string; count: number }[];
  dietary: { label: string; count: number }[];
  recent: {
    id: string;
    respondent_name: string;
    attendance: AttendanceOption;
    attendee_count: number;
    submitted_at: string;
    source: 'guest' | 'manual';
    invitation_id: string;
    invitation_title: string;
  }[];
  generated_at: string;
}

export async function fetchRsvpStats(invitationId: string | null): Promise<RsvpStats> {
  const { data, error } = await requireSupabase().rpc(
    'rsvp_stats',
    invitationId ? { p_invitation_id: invitationId } : {},
  );
  if (error) throw error;
  return data as unknown as RsvpStats;
}

/** % of invited guests (on the list) who answered. */
export function responseRate(s: Pick<RsvpStats, 'guests_total' | 'guests_responded'>): number {
  return s.guests_total ? Math.round((s.guests_responded / s.guests_total) * 100) : 0;
}
