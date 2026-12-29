import type { z } from 'zod';
import {
  eventInfoSchema,
  programItemSchema,
  rsvpSettingsSchema,
  slugSchema,
  titleSchema,
  hasContentSections,
  type InvitationDraft,
} from '@/features/invitations/model';
import { validateSectionContent } from '@/features/sections/registry';
import { themeSchema } from '@/features/theme/model';

/** validation.sections key for the whole-list error (not a section id). */
export const LIVE_SECTIONS_KEY = '_live';

export type FieldErrors = Record<string, string>;

export interface DraftValidation {
  title?: string | undefined;
  slug?: string | undefined;
  event: FieldErrors;
  theme: FieldErrors;
  rsvp: FieldErrors;
  sections: Record<string, string[]>;
  program: Record<string, FieldErrors>;
}

function flatten(err: z.ZodError | undefined): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of err?.issues ?? []) {
    const key = issue.path.join('.') || '_';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export function validateDraft(d: InvitationDraft): DraftValidation {
  const sections: Record<string, string[]> = {};
  for (const s of d.sections) {
    const r = validateSectionContent(s.type, s.content);
    const errs = r.ok ? [] : r.errors;
    if (s.title && s.title.length > 200) errs.push('Section heading must be at most 200 characters');
    if (errs.length) sections[s.id] = errs;
  }
  // A live invitation must keep something to show: autosave would publish an
  // empty page to guests immediately.
  if (d.invitation.status === 'published' && !hasContentSections(d.sections)) {
    sections[LIVE_SECTIONS_KEY] = [
      'This invitation is live. Keep at least one visible section, or unpublish it first.',
    ];
  }
  const program: Record<string, FieldErrors> = {};
  for (const p of d.program) {
    const r = programItemSchema.safeParse(p);
    if (!r.success) program[p.id] = flatten(r.error);
  }
  return {
    title: titleSchema.safeParse(d.invitation.title).error?.issues[0]?.message,
    slug: slugSchema.safeParse(d.invitation.slug).error?.issues[0]?.message,
    event: flatten(eventInfoSchema.safeParse(d.event).error),
    theme: flatten(themeSchema.safeParse(d.theme).error),
    rsvp: flatten(rsvpSettingsSchema.safeParse(d.rsvp).error),
    sections,
    program,
  };
}

export type StepKey = 'occasion' | 'event' | 'design' | 'content' | 'rsvp' | 'publish';

export function stepErrorCount(v: DraftValidation, step: StepKey): number {
  switch (step) {
    case 'event':
      return Object.keys(v.event).length + (v.title ? 1 : 0) + (v.slug ? 1 : 0);
    case 'design':
      return Object.keys(v.theme).length;
    case 'content':
      return Object.keys(v.sections).length + Object.keys(v.program).length;
    case 'rsvp':
      return Object.keys(v.rsvp).length;
    default:
      return 0;
  }
}

export function totalErrorCount(v: DraftValidation): number {
  return (['event', 'design', 'content', 'rsvp'] as const).reduce((n, s) => n + stepErrorCount(v, s), 0);
}
