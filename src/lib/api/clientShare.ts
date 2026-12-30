import { requireSupabase } from '@/lib/supabase';
import { csvBlob, downloadBlob, toCsv } from '@/features/guests/csv';
import { ATTENDANCE_SHORT } from '@/features/rsvp/model';

export interface ClientShareRecord {
  invitation_id: string;
  token: string;
  enabled: boolean;
  allow_manual_rsvp: boolean;
  allow_check_in: boolean;
  updated_at: string;
  last_accessed_at: string | null;
}

export interface ClientRsvpMeta {
  title: string;
  start_at: string | null;
  time_zone: string;
  venue_name: string | null;
  allow_manual_rsvp: boolean;
  allow_check_in: boolean;
}

export interface ClientRsvpResponseItem {
  id: string;
  guest_id: string | null;
  respondent_name: string;
  respondent_email: string | null;
  respondent_phone: string | null;
  attendance: 'accept' | 'decline' | 'maybe';
  attendee_count: number;
  companions: unknown;
  meal: string | null;
  dietary: string | null;
  special_requests: string | null;
  message: string | null;
  source: 'guest' | 'manual';
  submitted_at: string;
  table_name: string | null;
  group_name: string | null;
  checked_in_at: string | null;
  checked_in_count: number | null;
}

export interface ClientPendingGuest {
  id: string;
  name: string;
  group_name: string | null;
  table_name: string | null;
  allowed_seats: number;
  checked_in_at: string | null;
  checked_in_count: number | null;
}

export interface ClientRsvpPayload {
  invitation: {
    id: string;
    title: string;
    slug: string;
    start_at: string | null;
    time_zone: string;
    venue_name: string | null;
    status: string;
  };
  permissions: {
    allow_manual_rsvp: boolean;
    allow_check_in: boolean;
  };
  stats: {
    invited_guests: number;
    confirmed_responses: number;
    declined_responses: number;
    maybe_responses: number;
    pending_guests: number;
    attending_headcount: number;
    checked_in_headcount: number;
  };
  responses: ClientRsvpResponseItem[];
  pending_guests: ClientPendingGuest[];
}

export async function getClientRsvpShare(invitationId: string): Promise<ClientShareRecord | null> {
  const { data, error } = await requireSupabase()
    .from('client_rsvp_shares')
    .select('invitation_id, token, enabled, allow_manual_rsvp, allow_check_in, updated_at, last_accessed_at')
    .eq('invitation_id', invitationId)
    .maybeSingle();
  if (error) throw error;
  return (data as ClientShareRecord | null) ?? null;
}

export async function upsertClientRsvpShare(params: {
  invitationId: string;
  pin?: string | null;
  allowManualRsvp: boolean;
  allowCheckIn: boolean;
  regenerateToken?: boolean;
}): Promise<ClientShareRecord> {
  const { data, error } = await requireSupabase().rpc('admin_upsert_client_rsvp_share', {
    p_invitation_id: params.invitationId,
    ...(params.pin ? { p_pin: params.pin.trim() } : {}),
    p_allow_manual_rsvp: params.allowManualRsvp,
    p_allow_check_in: params.allowCheckIn,
    p_regenerate_token: Boolean(params.regenerateToken),
  });
  if (error) throw error;
  return data as unknown as ClientShareRecord;
}

export async function revokeClientRsvpShare(invitationId: string): Promise<void> {
  const { error } = await requireSupabase().rpc('admin_revoke_client_rsvp_share', {
    p_invitation_id: invitationId,
  });
  if (error) throw error;
}

export async function fetchClientRsvpMeta(token: string): Promise<ClientRsvpMeta | null> {
  const { data, error } = await requireSupabase().rpc('client_rsvp_meta', { p_token: token });
  if (error) throw error;
  return (data as unknown as ClientRsvpMeta | null) ?? null;
}

export async function unlockClientRsvp(token: string, pin: string): Promise<ClientRsvpPayload> {
  const { data, error } = await requireSupabase().rpc('client_rsvp_unlock', {
    p_token: token,
    p_pin: pin.trim(),
  });
  if (error) throw error;
  return data as unknown as ClientRsvpPayload;
}

export async function recordClientManualRsvp(params: {
  token: string;
  pin: string;
  name: string;
  attendance: 'accept' | 'decline' | 'maybe';
  attendeeCount: number;
  message?: string;
  dietary?: string;
  phone?: string;
}): Promise<ClientRsvpPayload> {
  const { data, error } = await requireSupabase().rpc('client_rsvp_record_manual', {
    p_token: params.token,
    p_pin: params.pin.trim(),
    p_name: params.name.trim(),
    p_attendance: params.attendance,
    p_attendee_count: params.attendance === 'decline' ? 0 : Math.max(1, params.attendeeCount),
    ...(params.message?.trim() ? { p_message: params.message.trim() } : {}),
    ...(params.dietary?.trim() ? { p_dietary: params.dietary.trim() } : {}),
    ...(params.phone?.trim() ? { p_phone: params.phone.trim() } : {}),
  });
  if (error) throw error;
  return data as unknown as ClientRsvpPayload;
}

export async function toggleClientCheckIn(params: {
  token: string;
  pin: string;
  guestId: string;
  checkedIn: boolean;
  count?: number;
}): Promise<ClientRsvpPayload> {
  const { data, error } = await requireSupabase().rpc('client_rsvp_check_in', {
    p_token: params.token,
    p_pin: params.pin.trim(),
    p_guest_id: params.guestId,
    p_checked_in: params.checkedIn,
    ...(params.count !== undefined ? { p_count: params.count } : {}),
  });
  if (error) throw error;
  return data as unknown as ClientRsvpPayload;
}

export function exportClientResponsesCsv(payload: ClientRsvpPayload): void {
  const stamp = new Date().toISOString().slice(0, 10);
  const headers = [
    'Name',
    'Response',
    'Guests',
    'Phone',
    'Email',
    'Companions',
    'Meal',
    'Dietary',
    'Special requests',
    'Message',
    'Group',
    'Table',
    'Source',
    'Submitted at',
    'Checked in',
  ];
  const rows: (string | number | null | undefined)[][] = payload.responses.map((r) => [
    r.respondent_name,
    ATTENDANCE_SHORT[r.attendance],
    r.attendee_count,
    r.respondent_phone,
    r.respondent_email,
    Array.isArray(r.companions) ? r.companions.map(String).join('; ') : '',
    r.meal,
    r.dietary,
    r.special_requests,
    r.message,
    r.group_name,
    r.table_name,
    r.source === 'manual' ? 'Added manually' : 'Web RSVP',
    r.submitted_at,
    r.checked_in_at ? `Yes (${r.checked_in_count ?? r.attendee_count})` : 'No',
  ]);
  for (const g of payload.pending_guests) {
    rows.push([
      g.name,
      'Pending',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      g.group_name,
      g.table_name,
      'Guest list',
      '',
      g.checked_in_at ? `Yes (${g.checked_in_count ?? g.allowed_seats})` : 'No',
    ]);
  }
  downloadBlob(csvBlob(toCsv(headers, rows)), `rsvp-${payload.invitation.slug}-${stamp}.csv`);
}
