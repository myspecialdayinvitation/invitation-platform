import { z } from 'zod';
import {
  DEFAULT_FONT_PAIR,
  FONT_PAIR_PRESETS,
  getFontPair,
  googleFontsUrl,
  type FontPairPreset,
} from '@/lib/catalog/fontPairs';
import {
  ANIMATION_LEVELS,
  BACKGROUND_TYPES,
  BUTTON_STYLES,
  CARD_STYLES,
  DECORATION_TOGGLES,
  DEFAULT_THEME_OPTIONS,
  FRAMES,
  OPENING_STYLES,
  ORNAMENTS,
  SECTION_SPACINGS,
  TEXTURES,
  type AnimationLevel,
  type ButtonStyle,
  type DecorationToggle,
  type Palette,
  type ThemeBackground,
  type ThemeOptions,
  BACKDROPS,
  CARD_ACCENTS,
  CARD_SHAPES,
  DEFAULT_STATIONERY,
  LINER_PATTERNS,
  MILESTONE_BADGES,
  PAGE_DECORS,
  SEAL_STYLES,
  STAMP_MOTIFS,
  TEXT_ALIGNS,
  type Stationery,
} from '@/lib/catalog/theme';
import { HEX_COLOR } from '@/features/sections/fields';

/** Advanced typography overrides. Font-pair presets are the default; these are optional. */
export interface AdvancedTypography {
  headingFamily?: string | undefined;
  bodyFamily?: string | undefined;
  /** Body font size in px (14-22) */
  baseSize?: number | undefined;
  /** Heading size multiplier (0.75-1.5) */
  headingScale?: number | undefined;
  /** Heading letter-spacing in em (-0.02 - 0.3) */
  letterSpacing?: number | undefined;
  /** Heading weight (300-800) */
  headingWeight?: number | undefined;
}

/** Mirrors public.theme_settings (snake_case columns). */
export interface ThemeSettings {
  palette: Palette;
  font_pair_preset: string;
  advanced_typography: AdvancedTypography | null;
  background: ThemeBackground;
  button_style: ButtonStyle;
  animation_level: AnimationLevel;
  decorations: DecorationToggle[];
  options: ThemeOptions;
}

const keys = <T extends readonly { key: string }[]>(xs: T) =>
  xs.map((x) => x.key) as unknown as [T[number]['key'], ...T[number]['key'][]];

const color = z.string().regex(HEX_COLOR, 'Use a #RRGGBB color');

export const paletteSchema = z.object({
  background: color,
  surface: color,
  primary: color,
  secondary: color,
  accent: color,
  text: color,
  muted: color,
});

const FONT_FAMILIES: string[] = [
  ...new Set<string>(FONT_PAIR_PRESETS.flatMap((p) => [p.heading.family, p.body.family])),
].sort();
export const AVAILABLE_FONT_FAMILIES: readonly string[] = FONT_FAMILIES;

export const advancedTypographySchema = z.object({
  headingFamily: z
    .string()
    .refine((f) => FONT_FAMILIES.includes(f), 'Unknown font')
    .optional(),
  bodyFamily: z
    .string()
    .refine((f) => FONT_FAMILIES.includes(f), 'Unknown font')
    .optional(),
  baseSize: z.number().min(14).max(22).optional(),
  headingScale: z.number().min(0.75).max(1.5).optional(),
  letterSpacing: z.number().min(-0.02).max(0.3).optional(),
  headingWeight: z.number().int().min(300).max(800).optional(),
});

export const stationerySchema = z.object({
  envelopeColor: color,
  liner: z.enum(keys(LINER_PATTERNS)),
  linerColor: color,
  linerInk: color,
  stamp: z.boolean(),
  stampMotif: z.enum(keys(STAMP_MOTIFS)),
  seal: z.enum(keys(SEAL_STYLES)),
  sealColor: color,
  backdrop: z.enum(keys(BACKDROPS)),
  backdropColor: color,
  cardShape: z.enum(keys(CARD_SHAPES)),
  cardColor: color,
});

/** Lenient per-field merge so one bad value never drops the whole stationery. */
export function normalizeStationery(raw: unknown, fallback: Stationery = DEFAULT_STATIONERY): Stationery {
  const r = obj(raw);
  const out = { ...fallback } as Record<string, unknown>;
  for (const [k, schema] of Object.entries(stationerySchema.shape)) {
    const p = (schema as z.ZodType).safeParse(r[k]);
    if (p.success) out[k] = p.data;
  }
  return out as unknown as Stationery;
}

export const themeOptionsSchema = z.object({
  ornament: z.enum(keys(ORNAMENTS)),
  frame: z.enum(keys(FRAMES)),
  opening: z.enum(keys(OPENING_STYLES)),
  cardStyle: z.enum(keys(CARD_STYLES)),
  sectionSpacing: z.enum(keys(SECTION_SPACINGS)),
  radius: z.number().int().min(0).max(40),
  textAlign: z.enum(keys(TEXT_ALIGNS)).optional(),
  milestoneBadge: z.enum(keys(MILESTONE_BADGES)).optional(),
  cardAccents: z.array(z.enum(keys(CARD_ACCENTS))).max(3).optional(),
  pageDecor: z.enum(keys(PAGE_DECORS)).optional(),
  stationery: stationerySchema.optional(),
});

export const themeSchema = z.object({
  palette: paletteSchema,
  font_pair_preset: z.string().refine((k) => !!getFontPair(k), 'Unknown font pairing'),
  advanced_typography: advancedTypographySchema.nullable(),
  background: z.object({
    type: z.enum(BACKGROUND_TYPES),
    value: z.string().max(600),
    texture: z.enum(keys(TEXTURES)).optional(),
  }),
  button_style: z.enum(BUTTON_STYLES),
  animation_level: z.enum(ANIMATION_LEVELS),
  decorations: z.array(z.enum(keys(DECORATION_TOGGLES))).max(DECORATION_TOGGLES.length),
  options: themeOptionsSchema,
});

export const DEFAULT_PALETTE: Palette = {
  background: '#FBFAF7',
  surface: '#FFFFFF',
  primary: '#2B2A28',
  secondary: '#EFEBE3',
  accent: '#A68A64',
  text: '#2B2A28',
  muted: '#6F6A62',
};

export const DEFAULT_THEME: ThemeSettings = {
  palette: DEFAULT_PALETTE,
  font_pair_preset: DEFAULT_FONT_PAIR,
  advanced_typography: null,
  background: { type: 'solid', value: DEFAULT_PALETTE.background },
  button_style: 'pill',
  animation_level: 'subtle',
  decorations: [],
  options: DEFAULT_THEME_OPTIONS,
};

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** Lenient: anything invalid falls back to the default value for that part. */
export function normalizeTheme(raw: unknown): ThemeSettings {
  const r = obj(raw);
  const pick = <T>(schema: z.ZodType<T>, value: unknown, fallback: T): T => {
    const p = schema.safeParse(value);
    return p.success ? p.data : fallback;
  };
  const legacyAnim =
    r.animation_level === 'moderate' || r.animation_level === 'rich' ? 'lively' : r.animation_level;
  const palette = { ...DEFAULT_PALETTE, ...obj(r.palette) };
  return {
    palette: pick(paletteSchema, palette, DEFAULT_PALETTE),
    font_pair_preset: pick(themeSchema.shape.font_pair_preset, r.font_pair_preset, DEFAULT_FONT_PAIR),
    advanced_typography: pick(themeSchema.shape.advanced_typography, r.advanced_typography ?? null, null),
    background: pick(themeSchema.shape.background, r.background, {
      type: 'solid',
      value: palette.background as string,
    }),
    button_style: pick(themeSchema.shape.button_style, r.button_style, 'pill'),
    animation_level: pick(themeSchema.shape.animation_level, legacyAnim, 'subtle'),
    decorations: pick(
      themeSchema.shape.decorations,
      Array.isArray(r.decorations)
        ? r.decorations.filter((d) => DECORATION_TOGGLES.some((t) => t.key === d))
        : [],
      [],
    ),
    options: normalizeOptions(r.options, pick(paletteSchema, palette, DEFAULT_PALETTE)),
  };
}

function hexMix(a: string, b: string, t: number): string {
  const pa = a.match(/\w\w/g)!.map((x) => parseInt(x, 16));
  const pb = b.match(/\w\w/g)!.map((x) => parseInt(x, 16));
  return `#${pa
    .map((v, i) =>
      Math.round(v + (pb[i]! - v) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase()}`;
}

/**
 * Stationery that matches a palette - used for invitations saved before the
 * card & envelope settings existed, so switching to it looks coherent.
 */
export function stationeryFromPalette(p: Palette): Stationery {
  return {
    ...DEFAULT_STATIONERY,
    envelopeColor: hexMix(p.primary, '#FFFFFF', 0.72),
    linerColor: hexMix(p.secondary, '#FFFFFF', 0.4),
    linerInk: p.accent,
    sealColor: hexMix(p.accent, '#000000', 0.12),
    backdropColor: hexMix(p.background, p.primary, 0.06),
    cardColor: p.surface,
  };
}

function normalizeOptions(raw: unknown, palette: Palette): ThemeOptions {
  const o = obj(raw);
  const { stationery: _s, ...rest } = o;
  const cleaned: Record<string, unknown> = { ...DEFAULT_THEME_OPTIONS, ...rest };
  if (cleaned.textAlign !== undefined && !TEXT_ALIGNS.some((a) => a.key === cleaned.textAlign)) {
    delete cleaned.textAlign;
  }
  if (
    cleaned.milestoneBadge !== undefined &&
    !MILESTONE_BADGES.some((b) => b.key === cleaned.milestoneBadge)
  ) {
    delete cleaned.milestoneBadge;
  }
  if (cleaned.pageDecor !== undefined && !PAGE_DECORS.some((p) => p.key === cleaned.pageDecor)) {
    delete cleaned.pageDecor;
  }
  if (cleaned.cardAccents !== undefined) {
    cleaned.cardAccents = Array.isArray(cleaned.cardAccents)
      ? [
          ...new Set(
            cleaned.cardAccents.filter((a) => CARD_ACCENTS.some((c) => c.key === a)),
          ),
        ].slice(0, 3)
      : [];
  }
  const base = themeOptionsSchema.omit({ stationery: true }).safeParse(cleaned);
  const { stationery: _d, ...defaults } = DEFAULT_THEME_OPTIONS;
  return {
    ...(base.success ? base.data : defaults),
    stationery: normalizeStationery(o.stationery, stationeryFromPalette(palette)),
  };
}

/** The stationery settings of a theme (always complete). */
export function themeStationery(theme: ThemeSettings): Stationery {
  return theme.options.stationery ?? DEFAULT_STATIONERY;
}

/** templates.theme_json (camelCase) -> ThemeSettings. */
export function themeFromTemplate(themeJson: unknown): ThemeSettings {
  const t = obj(themeJson);
  return normalizeTheme({
    palette: t.palette,
    font_pair_preset: t.fontPairPreset,
    advanced_typography: t.advancedTypography ?? null,
    background: t.background,
    button_style: t.buttonStyle,
    animation_level: t.animationLevel,
    decorations: t.decorations,
    options: t.options,
  });
}

/** ThemeSettings -> templates.theme_json (camelCase), for "Save as template". */
export function themeToTemplateJson(theme: ThemeSettings): Record<string, unknown> {
  return {
    palette: theme.palette,
    fontPairPreset: theme.font_pair_preset,
    advancedTypography: theme.advanced_typography,
    background: theme.background,
    buttonStyle: theme.button_style,
    animationLevel: theme.animation_level,
    decorations: theme.decorations,
    options: theme.options,
  };
}

export interface ResolvedFonts {
  heading: string; // CSS font-family value
  body: string;
  headingWeight: number;
  stylesheets: string[];
  preset: FontPairPreset;
}

function familyFallback(family: string): string {
  for (const p of FONT_PAIR_PRESETS) {
    if (p.heading.family === family) return p.heading.fallback;
    if (p.body.family === family) return p.body.fallback;
  }
  return 'serif';
}

function familyWeights(family: string): number[] {
  const set = new Set<number>();
  for (const p of FONT_PAIR_PRESETS) {
    if (p.heading.family === family) p.heading.weights.forEach((w) => set.add(w));
    if (p.body.family === family) p.body.weights.forEach((w) => set.add(w));
  }
  return [...set];
}

export function resolveFonts(theme: ThemeSettings): ResolvedFonts {
  const preset = getFontPair(theme.font_pair_preset) ?? getFontPair(DEFAULT_FONT_PAIR)!;
  const adv = theme.advanced_typography ?? {};
  const headingFamily = adv.headingFamily ?? preset.heading.family;
  const bodyFamily = adv.bodyFamily ?? preset.body.family;
  const stylesheets = new Set<string>([googleFontsUrl(preset)]);
  for (const fam of [headingFamily, bodyFamily]) {
    if (fam !== preset.heading.family && fam !== preset.body.family) {
      stylesheets.add(
        googleFontsUrl({
          key: 'x',
          label: fam,
          mood: '',
          heading: { family: fam, weights: familyWeights(fam), fallback: familyFallback(fam) },
          body: { family: fam, weights: familyWeights(fam), fallback: familyFallback(fam) },
        }),
      );
    }
  }
  const defaultWeight =
    headingFamily === preset.heading.family
      ? preset.heading.weights.includes(500 as never)
        ? 500
        : preset.heading.weights[0]
      : 400;
  return {
    heading: `'${headingFamily}', ${familyFallback(headingFamily)}`,
    body: `'${bodyFamily}', ${familyFallback(bodyFamily)}`,
    headingWeight: adv.headingWeight ?? defaultWeight ?? 400,
    stylesheets: [...stylesheets],
    preset,
  };
}

/** True when the heading font is a script face (affects sizing/letter-spacing). */
export function isScriptFamily(family: string): boolean {
  return familyFallback(family) === 'cursive';
}
