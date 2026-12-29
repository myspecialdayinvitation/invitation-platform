import { ATTENDANCE_SHORT } from '@/features/rsvp/model';
import type { CustomQuestion } from '@/features/invitations/model';
import { guestStatus, type GuestWithResponse, type ResponseRow } from '@/lib/api/guests';
import { csvBlob, downloadBlob, toCsv } from './csv';
import { guestLink } from './codes';

const stamp = () => new Date().toISOString().slice(0, 10);
const companions = (v: unknown) => (Array.isArray(v) ? v.map(String).join('; ') : '');

export function exportGuestsCsv(guests: GuestWithResponse[], publicUrl: string, slug: string): void {
  const headers = [
    'Name',
    'Email',
    'Mobile',
    'Guest code',
    'Personal link',
    'Allowed seats',
    'Plus-one',
    'Group',
    'Table',
    'Seat',
    'RSVP',
    'Guests attending',
    'Companions',
    'Meal',
    'Dietary',
    'Message',
    'Responded at',
    'Source',
    'Checked in at',
    'Checked-in party',
    'Notes',
  ];
  const rows = guests.map((g) => {
    const r = g.response;
    const st = guestStatus(g);
    return [
      g.name,
      g.email,
      g.phone,
      g.code,
      guestLink(publicUrl, g.code),
      g.allowed_seats,
      g.plus_one_allowed ? 'yes' : 'no',
      g.group_name,
      g.table_name,
      g.seat_label,
      st === 'pending' ? 'Pending' : ATTENDANCE_SHORT[st],
      r ? r.attendee_count : '',
      companions(r?.companions),
      r?.meal,
      r?.dietary,
      r?.message,
      r?.submitted_at,
      r?.source,
      g.checked_in_at,
      g.checked_in_count,
      g.notes,
    ];
  });
  downloadBlob(csvBlob(toCsv(headers, rows)), `guests-${slug}-${stamp()}.csv`);
}

export function exportResponsesCsv(
  responses: (ResponseRow & {
    guest: { name: string; code: string; table_name: string | null } | null;
    invitation?: { title: string } | null;
  })[],
  questions: CustomQuestion[],
  filename: string,
): void {
  const headers = [
    'Submitted at',
    'Invitation',
    'Name',
    'Email',
    'Mobile',
    'Response',
    'Guests',
    'Companions',
    'Meal',
    'Dietary',
    'Special requests',
    'Message',
    'Guest list entry',
    'Guest code',
    'Table',
    'Source',
    ...questions.map((q) => q.label),
  ];
  const rows = responses.map((r) => {
    const answers = (r.answers ?? {}) as Record<string, string>;
    return [
      r.submitted_at,
      r.invitation?.title ?? '',
      r.respondent_name,
      r.respondent_email,
      r.respondent_phone,
      ATTENDANCE_SHORT[r.attendance],
      r.attendee_count,
      companions(r.companions),
      r.meal,
      r.dietary,
      r.requests,
      r.message,
      r.guest?.name ?? '(public link)',
      r.guest?.code ?? '',
      r.guest?.table_name ?? '',
      r.source,
      ...questions.map((q) => answers[q.id] ?? ''),
    ];
  });
  downloadBlob(csvBlob(toCsv(headers, rows)), `${filename}-${stamp()}.csv`);
}
