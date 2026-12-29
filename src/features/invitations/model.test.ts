import { describe, expect, it } from 'vitest';
import { SECTION_TYPES } from '@/lib/catalog/sectionTypes';
import { SYSTEM_TEMPLATES } from '@/lib/catalog/templates';
import { FONT_PAIR_PRESETS } from '@/lib/catalog/fontPairs';
import {
  SECTION_DEFS,
  defaultSectionContent,
  readSectionContent,
  validateSectionContent,
} from '@/features/sections/registry';
import { normalizeTheme, themeFromTemplate, themeSchema, themeToTemplateJson } from '@/features/theme/model';
import {
  eventInfoSchema,
  EMPTY_EVENT,
  newDraft,
  publishBlockers,
  blankSections,
  hasContentSections,
  ESSENTIAL_SECTIONS,
  rsvpSettingsSchema,
  DEFAULT_RSVP,
  sectionsFromTemplate,
  slugSchema,
  toSavePayload,
} from './model';

describe('section registry', () => {
  it('defines every catalog section type and valid defaults', () => {
    for (const s of SECTION_TYPES) {
      expect(SECTION_DEFS[s.key], s.key).toBeDefined();
      const r = validateSectionContent(s.key, defaultSectionContent(s.key));
      expect(r.ok, s.key).toBe(true);
    }
  });

  it('validates URLs, lengths, list sizes and enums', () => {
    expect(validateSectionContent('gallery', { images: [{ url: 'javascript:alert(1)' }] }).ok).toBe(false);
    expect(validateSectionContent('gallery', { images: [{ url: 'https://x.test/a.jpg' }] }).ok).toBe(true);
    expect(validateSectionContent('cover', { seal: 'ABCD' }).ok).toBe(false);
    expect(
      validateSectionContent('faq', {
        items: Array.from({ length: 31 }, () => ({ question: 'q', answer: 'a' })),
      }).ok,
    ).toBe(false);
    expect(validateSectionContent('dress_code', { colors: [{ color: 'red', label: 'x' }] }).ok).toBe(false);
  });

  it('strips unknown keys and falls back per field when reading for render', () => {
    const c = readSectionContent('hero', { headline: 'Sofia', imageShape: 'hexagon', evil: '<script>' });
    expect(c.headline).toBe('Sofia');
    expect(c.imageShape).toBe('circle');
    expect(c).not.toHaveProperty('evil');
    const g = readSectionContent('gallery', { layout: 'grid', images: 'nope' });
    expect(g.images).toEqual([]);
  });
});

describe('theme model', () => {
  it('every system template produces a valid theme with an existing font pair', () => {
    for (const t of SYSTEM_TEMPLATES) {
      const theme = themeFromTemplate(t.theme);
      expect(themeSchema.safeParse(theme).success, t.slug).toBe(true);
      expect(theme.font_pair_preset).toBe(t.theme.fontPairPreset);
      expect(FONT_PAIR_PRESETS.some((p) => p.key === theme.font_pair_preset)).toBe(true);
      expect(theme.options).toEqual(t.theme.options);
    }
  });

  it('templates are visually distinct (palette + font + ornament combos are unique)', () => {
    const sigs = SYSTEM_TEMPLATES.map(
      (t) => `${t.theme.palette.primary}|${t.theme.fontPairPreset}|${t.theme.options.ornament}`,
    );
    expect(new Set(sigs).size).toBe(SYSTEM_TEMPLATES.length);
    expect(new Set(SYSTEM_TEMPLATES.map((t) => t.theme.options.ornament)).size).toBe(SYSTEM_TEMPLATES.length);
  });

  it('normalizes legacy/invalid values leniently', () => {
    const t = normalizeTheme({
      animation_level: 'rich',
      palette: { primary: 'red' },
      options: { radius: 999 },
    });
    expect(t.animation_level).toBe('lively');
    expect(t.palette.primary).toMatch(/^#/);
    expect(t.options.radius).toBeLessThanOrEqual(40);
  });

  it('round-trips through template json', () => {
    const theme = themeFromTemplate(SYSTEM_TEMPLATES[6]!.theme);
    expect(themeFromTemplate(themeToTemplateJson(theme))).toEqual(theme);
  });
});

describe('invitation model', () => {
  const tpl = {
    id: 'tpl-1',
    theme_json: SYSTEM_TEMPLATES[6]!.theme,
    sections_json: [
      { type: 'hero', order: 1 },
      { type: 'cover', order: 0 },
      { type: 'nope', order: 2 },
    ],
  };

  it('creating from a template copies theme + sections (no live link) and skips unknown types', () => {
    const d = newDraft({ title: 'Sofia', slug: 'sofia-one', categoryId: 'c1', template: tpl });
    expect(d.invitation.template_id).toBe('tpl-1');
    expect(d.sections.map((s) => s.type)).toEqual(['cover', 'hero']);
    expect(d.theme.options.ornament).toBe('crown');
    // mutating the template afterwards does not affect the draft
    (tpl.theme_json as { palette: { primary: string } }).palette.primary = '#000000';
    expect(d.theme.palette.primary).not.toBe('#000000');
  });

  it('saved-template sections keep their title and content', () => {
    const s = sectionsFromTemplate([
      {
        type: 'faq',
        order: 0,
        visible: false,
        title: 'Q&A',
        content: { items: [{ question: 'Parking?', answer: 'Yes' }] },
      },
    ]);
    expect(s[0]).toMatchObject({ type: 'faq', title: 'Q&A', is_visible: false });
    expect((s[0]!.content.items as unknown[]).length).toBe(1);
  });

  it('blank drafts use the category recommendations, add the essentials and keep the footer last', () => {
    const d = newDraft({
      title: 'X',
      slug: 'xxx',
      categoryId: null,
      recommendedSections: ['cover', 'hero', 'map', 'gallery'],
    });
    expect(d.sections.map((s) => s.type)).toEqual([
      'cover',
      'hero',
      'gallery',
      'welcome',
      'event_details',
      'countdown',
      'venue',
      'rsvp',
      'footer',
    ]);
  });

  it('blank drafts are never empty, even without recommendations', () => {
    const d = newDraft({ title: 'X', slug: 'xxx', categoryId: null });
    const types = d.sections.map((s) => s.type);
    for (const t of ESSENTIAL_SECTIONS) expect(types).toContain(t);
    expect(types.at(-1)).toBe('footer');
    expect(blankSections(['hero', 'rsvp']).map((s) => s.type)).toEqual([
      'hero',
      'welcome',
      'event_details',
      'countdown',
      'venue',
      'rsvp',
      'footer',
    ]);
  });

  it('knows when sections render nothing on the page', () => {
    const s = (type: string, is_visible = true) => ({ type, is_visible });
    expect(hasContentSections([])).toBe(false);
    expect(hasContentSections([s('cover'), s('music'), s('hero', false)])).toBe(false);
    expect(hasContentSections([s('unknown_type')])).toBe(false);
    expect(hasContentSections([s('cover'), s('welcome')])).toBe(true);
  });

  it('blocks publishing an invitation without visible sections or a title', () => {
    const d = newDraft({ title: 'X', slug: 'xxx', categoryId: null, template: tpl });
    d.event.start_at = '2027-02-14T07:00:00.000Z';
    d.sections = d.sections.map((x) => ({ ...x, is_visible: false }));
    expect(publishBlockers(d).join(' ')).toMatch(/at least one visible section/);
    d.sections = [];
    d.invitation.title = '  ';
    expect(publishBlockers(d)).toEqual(
      expect.arrayContaining(['Add a title (Event info).', expect.stringMatching(/visible section/)]),
    );
  });

  it('save payload orders sections/program by position and never includes guests', () => {
    const d = newDraft({ title: 'X', slug: 'xxx', categoryId: null, template: tpl });
    const p = toSavePayload(d) as { sections: { sort_order: number }[]; guests?: unknown };
    expect(p.sections.map((s) => s.sort_order)).toEqual([0, 1]);
    expect(p.guests).toBeUndefined();
  });

  it('validates slugs', () => {
    expect(slugSchema.safeParse('sofia-turns-one').success).toBe(true);
    for (const bad of ['ab', 'Sofia', 'a--b', '-abc', 'abc-', 'has space', 'x'.repeat(81)]) {
      expect(slugSchema.safeParse(bad).success, bad).toBe(false);
    }
  });

  it('validates event info', () => {
    expect(eventInfoSchema.safeParse(EMPTY_EVENT).success).toBe(true);
    const bad = eventInfoSchema.safeParse({
      ...EMPTY_EVENT,
      start_at: '2027-02-14T07:00:00.000Z',
      end_at: '2027-02-14T06:00:00.000Z',
      time_zone: 'Nowhere/City',
      contact_email: 'nope',
      latitude: 14,
    });
    expect(bad.success).toBe(false);
    const paths = bad.error!.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['end_at', 'time_zone', 'contact_email', 'latitude']));
  });

  it('validates RSVP settings and custom questions', () => {
    expect(rsvpSettingsSchema.safeParse(DEFAULT_RSVP).success).toBe(true);
    expect(rsvpSettingsSchema.safeParse({ ...DEFAULT_RSVP, attendance_options: [] }).success).toBe(false);
    expect(
      rsvpSettingsSchema.safeParse({
        ...DEFAULT_RSVP,
        custom_questions: [{ id: '1', label: 'Song?', type: 'choice', required: false, options: ['one'] }],
      }).success,
    ).toBe(false);
  });

  it('lists publish blockers', () => {
    const d = newDraft({ title: 'X', slug: 'xxx', categoryId: null, template: tpl });
    expect(publishBlockers(d)).toContain('Set the event date and start time (Event info).');
    d.event.start_at = '2027-02-14T07:00:00.000Z';
    expect(publishBlockers(d)).toEqual([]);
  });
});
