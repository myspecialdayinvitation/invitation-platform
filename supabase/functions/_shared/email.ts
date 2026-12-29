/**
 * Optional email adapter (Resend HTTP API). It only runs when BOTH
 * RESEND_API_KEY and RSVP_EMAIL_FROM are configured as Edge Function secrets;
 * otherwise every send is skipped and reported as `not_configured`.
 * Pure: the fetch implementation is injected (unit-testable).
 */
export interface EmailConfig {
  apiKey: string | undefined;
  from: string | undefined;
}

export interface EmailMessage {
  to: string[];
  subject: string;
  text: string;
}

export type EmailResult =
  | { status: 'sent' }
  | { status: 'skipped'; reason: 'not_configured' | 'no_recipients' }
  | { status: 'failed'; httpStatus?: number };

export function emailConfigured(cfg: EmailConfig): boolean {
  return !!cfg.apiKey && !!cfg.from;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function sendEmail(
  cfg: EmailConfig,
  msg: EmailMessage,
  fetchImpl: typeof fetch,
  timeoutMs = 8000,
): Promise<EmailResult> {
  if (!emailConfigured(cfg)) return { status: 'skipped', reason: 'not_configured' };
  const to = [...new Set(msg.to.filter((t) => EMAIL.test(t)))].slice(0, 20);
  if (!to.length) return { status: 'skipped', reason: 'no_recipients' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: cfg.from, to, subject: msg.subject.slice(0, 200), text: msg.text }),
      signal: ctrl.signal,
    });
    return res.ok ? { status: 'sent' } : { status: 'failed', httpStatus: res.status };
  } catch {
    return { status: 'failed' };
  } finally {
    clearTimeout(timer);
  }
}

const ATTENDANCE_LABEL: Record<string, string> = {
  accept: 'Attending',
  decline: 'Not attending',
  maybe: 'Maybe',
};

export function adminRsvpEmail(r: {
  invitation_title: string;
  respondent_name: string;
  attendance: string;
  attendee_count: number;
  updated: boolean;
}): Pick<EmailMessage, 'subject' | 'text'> {
  const verb = r.updated ? 'updated their RSVP' : 'sent an RSVP';
  return {
    subject: `${r.updated ? 'Updated' : 'New'} RSVP: ${r.respondent_name} - ${r.invitation_title}`,
    text: [
      `${r.respondent_name} ${verb} for "${r.invitation_title}".`,
      `Response: ${ATTENDANCE_LABEL[r.attendance] ?? r.attendance}`,
      `Guests: ${r.attendee_count}`,
      '',
      'Open the admin panel to see the full response.',
    ].join('\n'),
  };
}

export function guestConfirmationEmail(r: {
  invitation_title: string;
  respondent_name: string;
  attendance: string;
  attendee_count: number;
}): Pick<EmailMessage, 'subject' | 'text'> {
  return {
    subject: `Your RSVP for ${r.invitation_title}`,
    text: [
      `Hi ${r.respondent_name},`,
      '',
      `Thank you! We received your RSVP for "${r.invitation_title}".`,
      `Your response: ${ATTENDANCE_LABEL[r.attendance] ?? r.attendance}${
        r.attendance === 'decline' ? '' : ` (${r.attendee_count} guest${r.attendee_count === 1 ? '' : 's'})`
      }`,
      '',
      'You can change your answer any time by opening your invitation link again.',
    ].join('\n'),
  };
}
