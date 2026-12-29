import { z } from 'zod';
import { SLUG_PATTERN } from '@/lib/utils';
import { DEFAULT_TIME_ZONE, isValidTimeZone } from '@/lib/time';
import { DEFAULT_THEME, normalizeTheme, themeFromTemplate, type ThemeSettings } from '@/features/theme/model';
import { defaultSectionContent, getSectionDef, readSectionContent } from '@/features/sections/registry';

export type InvitationStatus = 'draft' | 'published' | 'archived';
export type Visibility = 'public' | 'private';
export type AttendanceOption = 'accept' | 'decline' | 'maybe';

/** Mirrors public.event_details (without timestamps / invitation_id). */
export interface EventInfo {
  event_label: string | null;
  celebrant_name: string | null;
  couple_name_1: string | null;
  couple_name_2: string | null;
  host_names: string | null;
  message: string | null;
  start_at: string | null; // UTC ISO
  end_at: string | null;
  time_zone: string;
  venue_name: string | null;
  address: string | null;
  maps_url: string | null;
  latitude: number | null;
  longitude: number | null;
  dress_code: string | null;
  motif: string | null;
  instructions: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
}

export interface CustomQuestion {
  id: string;
  label: string;
  type: 'text' | 'choice' | 'yes_no';
  required: boolean;
  options: string[];
}

/** Mirrors public.rsvp_settings. */
export interface RsvpSettings {
  enabled: boolean;
  deadline: string | null;
  max_per_guest: number;
  allow_plus_one: boolean;
  attendance_options: AttendanceOption[];
  require_guest_code: boolean;
  custom_questions: CustomQuestion[];
  meal_options: string[];
  collect_email: boolean;
  collect_phone: boolean;
  collect_meal: boolean;
  collect_dietary: boolean;
  collect_requests: boolean;
  collect_message: boolean;
  /** RA 10173 notice shown next to the consent box (null = default text) */
  privacy_notice: string | null;
  /** shown on the guest's confirmation screen */
  confirmation_message: string | null;
  /** email the guest a confirmation (only when email is configured) */
  email_guest_confirmation: boolean;
}

export interface SectionInstance {
  id: string;
  type: string;
  title: string | null;
  is_visible: boolean;
  content: Record<string, unknown>;
}

export interface ProgramItemDraft {
  id: string;
  time_label: string | null;
  title: string;
  description: string | null;
  location: string | null;
  image_url: string | null;
  /** library file behind image_url (null for external links) */
  image_media_id: string | null;
}

export interface InvitationMeta {
  id: string;
  slug: string;
  title: string;
  category_id: string | null;
  template_id: string | null;
  status: InvitationStatus;
  visibility: Visibility;
  published_at: string | null;
}

/** Everything the wizard edits. */
export interface InvitationDraft {
  invitation: InvitationMeta;
  event: EventInfo;
  theme: ThemeSettings;
  rsvp: RsvpSettings;
  sections: SectionInstance[];
  program: ProgramItemDraft[];
}

/** What the renderer needs (preview + public page use the same shape). */
export interface RenderModel {
  invitation: {
    id: string;
    slug: string;
    title: string;
    status: InvitationStatus;
    categoryGroup?: string | null;
    visibility?: Visibility;
  };
  event: EventInfo;
  theme: ThemeSettings;
  sections: SectionInstance[];
  program: ProgramItemDraft[];
  rsvp: RsvpSettings;
}

export function toRenderModel(d: InvitationDraft, categoryGroup?: string | null): RenderModel {
  return {
    invitation: {
      id: d.invitation.id,
      slug: d.invitation.slug,
      title: d.invitation.title,
      status: d.invitation.status,
      categoryGroup: categoryGroup ?? null,
      visibility: d.invitation.visibility,
    },
    event: d.event,
    theme: d.theme,
    sections: d.sections,
    program: d.program,
    rsvp: d.rsvp,
  };
}

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------
export const EMPTY_EVENT: EventInfo = {
  event_label: null,
  celebrant_name: null,
  couple_name_1: null,
  couple_name_2: null,
  host_names: null,
  message: null,
  start_at: null,
  end_at: null,
  time_zone: DEFAULT_TIME_ZONE,
  venue_name: null,
  address: null,
  maps_url: null,
  latitude: null,
  longitude: null,
  dress_code: null,
  motif: null,
  instructions: null,
  contact_name: null,
  contact_phone: null,
  contact_email: null,
};

export const DEFAULT_RSVP: RsvpSettings = {
  enabled: true,
  deadline: null,
  max_per_guest: 2,
  allow_plus_one: false,
  attendance_options: ['accept', 'decline'],
  require_guest_code: false,
  custom_questions: [],
  meal_options: [],
  collect_email: false,
  collect_phone: false,
  collect_meal: false,
  collect_dietary: false,
  collect_requests: false,
  collect_message: true,
  privacy_notice: null,
  confirmation_message: null,
  email_guest_confirmation: false,
};

export function newId(): string {
  return crypto.randomUUID();
}

/** Category groups whose invitations name a couple. */
export function isCoupleCategory(groupKey: string | null | undefined): boolean {
  return groupKey === 'weddings';
}

export function makeSection(type: string, overrides: Partial<SectionInstance> = {}): SectionInstance {
  const def = getSectionDef(type);
  return {
    id: newId(),
    type,
    title: def?.defaultTitle ? def.defaultTitle : null,
    is_visible: true,
    content: defaultSectionContent(type),
    ...overrides,
  };
}

interface TemplateLike {
  id: string;
  theme_json: unknown;
  sections_json: unknown;
}

/**
 * Sections from templates.sections_json. System templates store
 * [{type, order, visible}]; saved templates may also include title + content.
 */
export function sectionsFromTemplate(sectionsJson: unknown): SectionInstance[] {
  if (!Array.isArray(sectionsJson)) return [];
  return sectionsJson
    .filter((s): s is Record<string, unknown> => !!s && typeof s === 'object' && typeof s.type === 'string')
    .filter((s) => !!getSectionDef(s.type as string))
    .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
    .map((s) => {
      const type = s.type as string;
      const base = makeSection(type);
      return {
        ...base,
        title: typeof s.title === 'string' ? s.title : base.title,
        is_visible: s.visible !== false && s.is_visible !== false,
        content: s.content ? readSectionContent(type, s.content) : base.content,
      };
    });
}

/** Section types that render nothing inline (cover = opening screen, music = floating player). */
const NON_CONTENT_TYPES = new Set(['cover', 'music']);

/**
 * True when at least one visible section renders something on the page.
 * Placeholders only render in admin previews. Used by the renderer (fallback
 * card), the wizard (publish blockers) and live-invitation validation.
 */
export function hasContentSections(
  sections: readonly Pick<SectionInstance, 'type' | 'is_visible'>[],
  mode: 'public' | 'preview' = 'public',
): boolean {
  return sections.some((s) => {
    if (!s.is_visible || NON_CONTENT_TYPES.has(s.type)) return false;
    const def = getSectionDef(s.type);
    if (!def) return false;
    return def.availability !== 'placeholder' || mode === 'preview';
  });
}

/**
 * The essentials every invitation needs: headline, message, date/time,
 * venue (with map + directions), countdown, RSVP and a closing footer.
 */
export const ESSENTIAL_SECTIONS = [
  'hero',
  'welcome',
  'event_details',
  'countdown',
  'venue',
  'rsvp',
  'footer',
] as const;

/**
 * Sections for a "Blank design" invitation: the category's recommended
 * sections, always topped up with the essentials (never zero sections).
 */
export function blankSections(recommended: readonly string[]): SectionInstance[] {
  const base = ['cover', ...ESSENTIAL_SECTIONS];
  const types = (recommended.length ? recommended : base)
    .filter((t) => !!getSectionDef(t))
    .filter((t) => t !== 'map' && t !== 'add_to_calendar') // venue + date sections already include these
    .filter((t, i, all) => all.indexOf(t) === i);
  const out = types.filter((t) => t !== 'footer');
  for (const t of ESSENTIAL_SECTIONS) {
    if (t === 'footer' || out.includes(t) || !getSectionDef(t)) continue;
    // keep the RSVP near the end, everything else before it
    const rsvpAt = out.indexOf('rsvp');
    if (t !== 'rsvp' && rsvpAt >= 0) out.splice(rsvpAt, 0, t);
    else out.push(t);
  }
  out.push('footer');
  return out.map((t) => makeSection(t));
}

export function newDraft(params: {
  title: string;
  slug: string;
  categoryId: string | null;
  template?: TemplateLike | null;
  recommendedSections?: readonly string[];
}): InvitationDraft {
  const id = newId();
  return {
    invitation: {
      id,
      slug: params.slug,
      title: params.title,
      category_id: params.categoryId,
      template_id: params.template?.id ?? null,
      status: 'draft',
      visibility: 'public',
      published_at: null,
    },
    event: { ...EMPTY_EVENT },
    theme: params.template ? themeFromTemplate(params.template.theme_json) : { ...DEFAULT_THEME },
    rsvp: { ...DEFAULT_RSVP },
    sections: params.template
      ? sectionsFromTemplate(params.template.sections_json)
      : blankSections(params.recommendedSections ?? []),
    program: [],
  };
}

// ---------------------------------------------------------------------------
// Validation (per wizard step)
// ---------------------------------------------------------------------------
const optText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters`)
    .transform((v) => (v === '' ? null : v))
    .nullable();

export const slugSchema = z
  .string()
  .trim()
  .min(3, 'Use at least 3 characters')
  .max(80, 'Use at most 80 characters')
  .regex(SLUG_PATTERN, 'Use lowercase letters, numbers and single dashes (e.g. sofia-turns-one)');

export const titleSchema = z
  .string()
  .trim()
  .min(1, 'Enter a title')
  .max(160, 'Title must be at most 160 characters');

const PHONE = /^[0-9+()\-\s.]{5,30}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const eventInfoSchema = z
  .object({
    event_label: optText(120, 'Event label'),
    celebrant_name: optText(200, 'Celebrant name'),
    couple_name_1: optText(200, 'Name'),
    couple_name_2: optText(200, 'Name'),
    host_names: optText(300, 'Hosts'),
    message: optText(4000, 'Message'),
    start_at: z.string().datetime({ offset: true }).nullable(),
    end_at: z.string().datetime({ offset: true }).nullable(),
    time_zone: z.string().refine(isValidTimeZone, 'Choose a valid time zone'),
    venue_name: optText(200, 'Venue'),
    address: optText(500, 'Address'),
    maps_url: optText(2000, 'Map link').refine(
      (v) => v === null || /^https?:\/\//i.test(v),
      'Map link must start with https://',
    ),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    dress_code: optText(300, 'Dress code'),
    motif: optText(200, 'Motif'),
    instructions: optText(4000, 'Instructions'),
    contact_name: optText(200, 'Contact name'),
    contact_phone: optText(30, 'Phone').refine(
      (v) => v === null || PHONE.test(v),
      'Enter a valid phone number',
    ),
    contact_email: optText(200, 'Email').refine((v) => v === null || EMAIL.test(v), 'Enter a valid email'),
  })
  .superRefine((v, ctx) => {
    if (v.start_at && v.end_at && new Date(v.end_at) < new Date(v.start_at)) {
      ctx.addIssue({ code: 'custom', path: ['end_at'], message: 'End must be after the start' });
    }
    if ((v.latitude === null) !== (v.longitude === null)) {
      ctx.addIssue({ code: 'custom', path: ['latitude'], message: 'Enter both latitude and longitude' });
    }
  });

/** Publishing needs a little more than saving a draft. */
export function publishBlockers(d: InvitationDraft): string[] {
  const out: string[] = [];
  if (!d.invitation.title.trim()) out.push('Add a title (Event info).');
  if (!d.event.start_at) out.push('Set the event date and start time (Event info).');
  if (!hasContentSections(d.sections))
    out.push('Add at least one visible section (Content) - otherwise guests only see a simple card.');
  const ev = eventInfoSchema.safeParse(d.event);
  if (!ev.success) out.push('Fix the errors in Event info.');
  if (!slugSchema.safeParse(d.invitation.slug).success) out.push('Fix the invitation link (slug).');
  return out;
}

export const customQuestionSchema = z
  .object({
    id: z.string().min(1),
    label: z.string().trim().min(1, 'Enter the question').max(200),
    type: z.enum(['text', 'choice', 'yes_no']),
    required: z.boolean(),
    options: z.array(z.string().trim().min(1, 'Options cannot be empty').max(100)).max(20),
  })
  .superRefine((q, ctx) => {
    if (q.type === 'choice' && q.options.length < 2) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Add at least two choices' });
    }
  });

export const rsvpSettingsSchema = z.object({
  enabled: z.boolean(),
  deadline: z.string().datetime({ offset: true }).nullable(),
  max_per_guest: z.number().int().min(1, 'At least 1').max(50, 'At most 50'),
  allow_plus_one: z.boolean(),
  attendance_options: z
    .array(z.enum(['accept', 'decline', 'maybe']))
    .min(1, 'Keep at least one attendance option'),
  require_guest_code: z.boolean(),
  custom_questions: z.array(customQuestionSchema).max(20),
  meal_options: z.array(z.string().trim().min(1).max(100)).max(20),
  collect_email: z.boolean(),
  collect_phone: z.boolean(),
  collect_meal: z.boolean(),
  collect_dietary: z.boolean(),
  collect_requests: z.boolean(),
  collect_message: z.boolean(),
  privacy_notice: z.string().max(2000, 'At most 2000 characters').nullable(),
  confirmation_message: z.string().max(1000, 'At most 1000 characters').nullable(),
  email_guest_confirmation: z.boolean(),
});

export const programItemSchema = z.object({
  id: z.string().min(1),
  time_label: optText(40, 'Time'),
  title: z.string().trim().min(1, 'Enter a title').max(160),
  description: optText(2000, 'Description'),
  location: optText(200, 'Location'),
  image_url: optText(2000, 'Image link').refine(
    (v) => v === null || /^https?:\/\//i.test(v),
    'Image link must start with https://',
  ),
  image_media_id: z.string().uuid().nullable().catch(null),
});

// ---------------------------------------------------------------------------
// DB mapping
// ---------------------------------------------------------------------------
function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function eventFromRow(row: Record<string, unknown> | null | undefined): EventInfo {
  if (!row) return { ...EMPTY_EVENT };
  const out = { ...EMPTY_EVENT } as Record<string, unknown>;
  for (const k of Object.keys(EMPTY_EVENT)) if (k in row) out[k] = row[k] ?? null;
  out.latitude = num(row.latitude);
  out.longitude = num(row.longitude);
  out.time_zone = (row.time_zone as string) || DEFAULT_TIME_ZONE;
  return out as unknown as EventInfo;
}

export function rsvpFromRow(row: Record<string, unknown> | null | undefined): RsvpSettings {
  if (!row) return { ...DEFAULT_RSVP };
  const out = { ...DEFAULT_RSVP } as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_RSVP)) if (k in row && row[k] !== null) out[k] = row[k];
  out.deadline = (row.deadline as string | null) ?? null;
  const qs = Array.isArray(row.custom_questions) ? row.custom_questions : [];
  out.custom_questions = qs
    .map((q) => customQuestionSchema.safeParse(q))
    .filter((r) => r.success)
    .map((r) => r.data);
  return out as unknown as RsvpSettings;
}

export function themeFromRow(row: Record<string, unknown> | null | undefined): ThemeSettings {
  return row ? normalizeTheme(row) : { ...DEFAULT_THEME };
}

export function sectionFromRow(row: {
  id: string;
  type: string;
  title: string | null;
  is_visible: boolean;
  content: unknown;
}): SectionInstance {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    is_visible: row.is_visible,
    content: readSectionContent(row.type, row.content),
  };
}

/** Payload for public.save_invitation(p_id, p_data). */
export function toSavePayload(d: InvitationDraft): Record<string, unknown> {
  return {
    invitation: {
      slug: d.invitation.slug,
      title: d.invitation.title,
      category_id: d.invitation.category_id,
      template_id: d.invitation.template_id,
      visibility: d.invitation.visibility,
    },
    event: d.event,
    theme: d.theme,
    rsvp: d.rsvp,
    sections: d.sections.map((s, i) => ({
      id: s.id,
      type: s.type,
      title: s.title,
      sort_order: i,
      is_visible: s.is_visible,
      content: s.content,
    })),
    program: d.program.map((p, i) => ({ ...p, sort_order: i })),
  };
}
