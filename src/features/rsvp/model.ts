import { z } from 'zod';
import type { AttendanceOption, CustomQuestion, RsvpSettings } from '@/features/invitations/model';

/**
 * Client-side RSVP model shared by the public form, the wizard's Test RSVP
 * and the admin manual-entry form. The server (submit-rsvp Edge Function +
 * rsvp_submit_core) re-validates everything - this is for fast feedback only.
 */
export const DEFAULT_PRIVACY_NOTICE =
  'By sending this RSVP you agree that the hosts may collect and use the details you provide (name, contact ' +
  'details and answers) only to organise this event, in line with the Philippine Data Privacy Act of 2012 ' +
  '(Republic Act No. 10173). Your details are visible only to the hosts and are never shown to other guests. ' +
  'You may ask the hosts to correct or delete your information at any time.';

export const ATTENDANCE_LABELS: Record<AttendanceOption, string> = {
  accept: 'Joyfully accept',
  decline: 'Regretfully decline',
  maybe: 'Maybe',
};

export const ATTENDANCE_SHORT: Record<AttendanceOption, string> = {
  accept: 'Attending',
  decline: 'Not attending',
  maybe: 'Maybe',
};

export interface GuestInfo {
  name: string;
  allowed_seats: number;
  plus_one_allowed: boolean;
  max_attendees: number;
}

export interface SavedResponse {
  respondent_name: string;
  respondent_email: string | null;
  respondent_phone: string | null;
  attendance: AttendanceOption;
  attendee_count: number;
  companions: string[];
  meal: string | null;
  dietary: string | null;
  requests: string | null;
  message: string | null;
  answers: Record<string, string>;
  submitted_at: string;
}

export interface RsvpLookup {
  guest: GuestInfo | null;
  response: SavedResponse | null;
}

export interface RsvpFormValues {
  name: string;
  email: string;
  phone: string;
  attendance: AttendanceOption | '';
  attendee_count: number;
  companions: string[];
  meal: string;
  dietary: string;
  requests: string;
  message: string;
  answers: Record<string, string>;
  consent: boolean;
}

export type RsvpErrorCode =
  | 'BAD_REQUEST'
  | 'NOT_FOUND'
  | 'DISABLED'
  | 'CLOSED'
  | 'CODE_REQUIRED'
  | 'INVALID_CODE'
  | 'INVALID'
  | 'TOO_MANY'
  | 'CONSENT_REQUIRED'
  | 'TOO_FAST'
  | 'RATE_LIMITED'
  | 'FORBIDDEN'
  | 'NOT_CONFIGURED'
  | 'SERVER_ERROR'
  | 'NETWORK';

export class RsvpError extends Error {
  constructor(
    public readonly code: RsvpErrorCode,
    message: string,
    public readonly field?: string,
    public readonly max?: number,
  ) {
    super(message);
    this.name = 'RsvpError';
  }
}

export interface RsvpClient {
  /** 'test' = wizard Test RSVP (saved as test data, excluded from stats) */
  mode: 'live' | 'test';
  /** guest code from a private link (?g=CODE) */
  code: string | null;
  lookup: () => Promise<RsvpLookup>;
  submit: (values: RsvpFormValues, startedAt: number) => Promise<{ updated: boolean }>;
}

/** Mirrors public.rsvp_max_attendees(). */
export function maxAttendees(
  s: Pick<RsvpSettings, 'max_per_guest' | 'allow_plus_one'>,
  guest: Pick<GuestInfo, 'allowed_seats' | 'plus_one_allowed'> | null,
): number {
  if (guest) return guest.allowed_seats + (guest.plus_one_allowed ? 1 : 0);
  return Math.max(1, s.max_per_guest) + (s.allow_plus_one ? 1 : 0);
}

export function isRsvpClosed(s: Pick<RsvpSettings, 'deadline'>, now: Date = new Date()): boolean {
  return !!s.deadline && now.getTime() > new Date(s.deadline).getTime();
}

export function emptyValues(s: RsvpSettings, guest: GuestInfo | null): RsvpFormValues {
  return {
    name: guest?.name ?? '',
    email: '',
    phone: '',
    attendance: s.attendance_options.length === 1 ? s.attendance_options[0]! : '',
    attendee_count: 1,
    companions: [],
    meal: '',
    dietary: '',
    requests: '',
    message: '',
    answers: {},
    consent: false,
  };
}

export function valuesFromResponse(r: SavedResponse): RsvpFormValues {
  return {
    name: r.respondent_name,
    email: r.respondent_email ?? '',
    phone: r.respondent_phone ?? '',
    attendance: r.attendance,
    attendee_count: Math.max(1, r.attendee_count),
    companions: Array.isArray(r.companions) ? r.companions.map(String) : [],
    meal: r.meal ?? '',
    dietary: r.dietary ?? '',
    requests: r.requests ?? '',
    message: r.message ?? '',
    answers: r.answers && typeof r.answers === 'object' ? r.answers : {},
    consent: false,
  };
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^[0-9+()\-\s.]{5,30}$/;

/** Returns field -> message (empty object = valid). */
export function validateRsvp(
  v: RsvpFormValues,
  s: RsvpSettings,
  max: number,
  opts: { requireConsent?: boolean } = {},
): Record<string, string> {
  const e: Record<string, string> = {};
  const name = v.name.trim();
  if (!name) e.name = 'Please enter your name.';
  else if (name.length > 200) e.name = 'Name is too long.';
  if (!v.attendance) e.attendance = 'Please choose a response.';
  else if (!s.attendance_options.includes(v.attendance)) e.attendance = 'Please choose a response.';
  if (s.collect_email && v.email.trim() && !EMAIL.test(v.email.trim()))
    e.email = 'Enter a valid email address.';
  if (s.collect_phone && v.phone.trim() && !PHONE.test(v.phone.trim()))
    e.phone = 'Enter a valid mobile number.';
  if (v.attendance && v.attendance !== 'decline') {
    if (!Number.isInteger(v.attendee_count) || v.attendee_count < 1) e.attendee_count = 'At least 1 guest.';
    else if (v.attendee_count > max)
      e.attendee_count = `This invitation is for up to ${max} ${max === 1 ? 'guest' : 'guests'}.`;
    if (s.collect_meal && s.meal_options.length && v.meal && !s.meal_options.includes(v.meal))
      e.meal = 'Choose one of the options.';
  }
  for (const q of s.custom_questions) {
    const a = (v.answers[q.id] ?? '').trim();
    if (!a && q.required && v.attendance !== 'decline') e[`answers.${q.id}`] = 'This question is required.';
    if (a && q.type === 'choice' && !q.options.includes(a))
      e[`answers.${q.id}`] = 'Choose one of the options.';
    if (a.length > 500) e[`answers.${q.id}`] = 'Answer is too long.';
  }
  if (v.message.length > 2000) e.message = 'Message is too long.';
  if (v.requests.length > 2000) e.requests = 'Too long.';
  if (opts.requireConsent !== false && !v.consent) e.consent = 'Please agree to the privacy notice.';
  return e;
}

/** Request body fields for submit (the client adds slug / code / tokens). */
export function toSubmitFields(v: RsvpFormValues, s: RsvpSettings) {
  const attending = v.attendance !== 'decline';
  return {
    name: v.name.trim(),
    email: s.collect_email ? v.email.trim() : '',
    phone: s.collect_phone ? v.phone.trim() : '',
    attendance: v.attendance as AttendanceOption,
    attendee_count: attending ? v.attendee_count : 0,
    companions: attending
      ? v.companions.slice(0, Math.max(0, v.attendee_count - 1)).map((c) => c.trim())
      : [],
    meal: s.collect_meal && attending ? v.meal : '',
    dietary: s.collect_dietary ? v.dietary.trim() : '',
    requests: s.collect_requests ? v.requests.trim() : '',
    message: s.collect_message ? v.message.trim() : '',
    answers: Object.fromEntries(
      s.custom_questions
        .map((q: CustomQuestion) => [q.id, (v.answers[q.id] ?? '').trim()] as const)
        .filter(([, a]) => a !== ''),
    ),
    consent: v.consent,
  };
}

export const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  email: 'Email',
  phone: 'Mobile number',
  attendance: 'Response',
  attendee_count: 'Number of guests',
  meal: 'Meal',
};

/** Shape check for data coming back from the server. */
export const savedResponseSchema = z.object({
  respondent_name: z.string(),
  respondent_email: z.string().nullable(),
  respondent_phone: z.string().nullable(),
  attendance: z.enum(['accept', 'decline', 'maybe']),
  attendee_count: z.number(),
  companions: z.array(z.unknown()).transform((a) => a.map(String)),
  meal: z.string().nullable(),
  dietary: z.string().nullable(),
  requests: z.string().nullable(),
  message: z.string().nullable(),
  answers: z
    .record(z.string(), z.unknown())
    .transform((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]))),
  submitted_at: z.string(),
});

export const lookupSchema = z.object({
  guest: z
    .object({
      name: z.string(),
      allowed_seats: z.number(),
      plus_one_allowed: z.boolean(),
      max_attendees: z.number(),
    })
    .nullable(),
  response: savedResponseSchema.nullable(),
});
