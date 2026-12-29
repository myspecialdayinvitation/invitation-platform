import type { GuestWithResponse } from '@/lib/api/guests';

/** Expected party size: RSVP count if they replied, otherwise their seats. */
export function partySize(
  g: Pick<GuestWithResponse, 'response' | 'allowed_seats' | 'plus_one_allowed'>,
): number {
  if (g.response && g.response.attendance !== 'decline') return g.response.attendee_count;
  return g.allowed_seats + (g.plus_one_allowed ? 1 : 0);
}
