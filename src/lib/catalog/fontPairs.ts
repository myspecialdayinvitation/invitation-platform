/**
 * Font-pairing presets. Invitations store only the preset key
 * (theme_settings.font_pair_preset); the advanced typography view (M4) can
 * override individual values via theme_settings.advanced_typography.
 *
 * NOTE: imported by scripts/generate-seed.ts with Node type-stripping, so keep
 * this file free of path aliases and runtime dependencies.
 */
export interface FontPairPreset {
  key: string;
  label: string;
  heading: { family: string; weights: number[]; fallback: string };
  body: { family: string; weights: number[]; fallback: string };
  mood: string;
}

export const FONT_PAIR_PRESETS = [
  {
    key: 'great-vibes-quicksand',
    label: 'Great Vibes + Quicksand',
    heading: { family: 'Great Vibes', weights: [400], fallback: 'cursive' },
    body: { family: 'Quicksand', weights: [400, 500, 600], fallback: 'sans-serif' },
    mood: 'Sweet script with a soft rounded body - baby showers, christenings, first birthdays',
  },
  {
    key: 'playfair-lato',
    label: 'Playfair Display + Lato',
    heading: { family: 'Playfair Display', weights: [400, 600, 700], fallback: 'serif' },
    body: { family: 'Lato', weights: [400, 700], fallback: 'sans-serif' },
    mood: 'Classic editorial contrast - works for almost any event',
  },
  {
    key: 'cormorant-montserrat',
    label: 'Cormorant Garamond + Montserrat',
    heading: { family: 'Cormorant Garamond', weights: [400, 500, 600], fallback: 'serif' },
    body: { family: 'Montserrat', weights: [400, 500], fallback: 'sans-serif' },
    mood: 'Refined and airy - minimalist weddings, debuts',
  },
  {
    key: 'cinzel-raleway',
    label: 'Cinzel + Raleway',
    heading: { family: 'Cinzel', weights: [400, 600], fallback: 'serif' },
    body: { family: 'Raleway', weights: [400, 500], fallback: 'sans-serif' },
    mood: 'Monumental capitals - black-tie, luxury, gala nights',
  },
  {
    key: 'dancing-script-nunito',
    label: 'Dancing Script + Nunito',
    heading: { family: 'Dancing Script', weights: [500, 700], fallback: 'cursive' },
    body: { family: 'Nunito', weights: [400, 600], fallback: 'sans-serif' },
    mood: 'Lively handwriting - garden parties, birthdays',
  },
  {
    key: 'pinyon-script-josefin-sans',
    label: 'Pinyon Script + Josefin Sans',
    heading: { family: 'Pinyon Script', weights: [400], fallback: 'cursive' },
    body: { family: 'Josefin Sans', weights: [300, 400, 600], fallback: 'sans-serif' },
    mood: 'Formal calligraphy with geometric body - romantic weddings',
  },
  {
    key: 'dm-serif-dm-sans',
    label: 'DM Serif Display + DM Sans',
    heading: { family: 'DM Serif Display', weights: [400], fallback: 'serif' },
    body: { family: 'DM Sans', weights: [400, 500, 700], fallback: 'sans-serif' },
    mood: 'Modern and confident - corporate, graduations',
  },
  {
    key: 'fredoka-nunito',
    label: 'Fredoka + Nunito',
    heading: { family: 'Fredoka', weights: [500, 600], fallback: 'sans-serif' },
    body: { family: 'Nunito', weights: [400, 600], fallback: 'sans-serif' },
    mood: 'Playful and friendly - kids parties',
  },
  {
    key: 'bodoni-moda-jost',
    label: 'Bodoni Moda + Jost',
    heading: { family: 'Bodoni Moda', weights: [400, 600], fallback: 'serif' },
    body: { family: 'Jost', weights: [300, 400, 500], fallback: 'sans-serif' },
    mood: 'Fashion-magazine luxury - modern luxe, black and gold',
  },
  {
    key: 'libre-baskerville-source-sans',
    label: 'Libre Baskerville + Source Sans 3',
    heading: { family: 'Libre Baskerville', weights: [400, 700], fallback: 'serif' },
    body: { family: 'Source Sans 3', weights: [400, 600], fallback: 'sans-serif' },
    mood: 'Traditional and highly legible - religious and family events',
  },
  {
    key: 'sacramento-lora',
    label: 'Sacramento + Lora',
    heading: { family: 'Sacramento', weights: [400], fallback: 'cursive' },
    body: { family: 'Lora', weights: [400, 500], fallback: 'serif' },
    mood: 'Warm and rustic - barn weddings, intimate dinners',
  },
  {
    key: 'yeseva-one-poppins',
    label: 'Yeseva One + Poppins',
    heading: { family: 'Yeseva One', weights: [400], fallback: 'serif' },
    body: { family: 'Poppins', weights: [300, 400, 500], fallback: 'sans-serif' },
    mood: 'Sunny and bold - tropical, beach and resort parties',
  },
] as const satisfies readonly FontPairPreset[];

export type FontPairKey = (typeof FONT_PAIR_PRESETS)[number]['key'];

export const DEFAULT_FONT_PAIR: FontPairKey = 'playfair-lato';

export function getFontPair(key: string): FontPairPreset | undefined {
  return FONT_PAIR_PRESETS.find((p) => p.key === key);
}

export function isFontPairKey(key: string): key is FontPairKey {
  return FONT_PAIR_PRESETS.some((p) => p.key === key);
}

/** Google Fonts CSS2 URL for a preset (used by the invitation renderer and previews). */
export function googleFontsUrl(preset: FontPairPreset): string {
  const fam = (f: { family: string; weights: number[] }) =>
    `family=${f.family.replace(/ /g, '+')}:wght@${[...f.weights].sort((a, b) => a - b).join(';')}`;
  const parts =
    preset.heading.family === preset.body.family
      ? [fam(preset.heading)]
      : [fam(preset.heading), fam(preset.body)];
  return `https://fonts.googleapis.com/css2?${parts.join('&')}&display=swap`;
}
