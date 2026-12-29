/**
 * Theme vocabulary shared by templates, the theme editor and the renderer.
 * Keep free of path aliases and runtime dependencies: imported by
 * scripts/generate-seed.ts (Node type-stripping).
 */

export interface Palette {
  background: string;
  surface: string;
  primary: string;
  secondary: string;
  accent: string;
  text: string;
  muted: string;
}

export const PALETTE_KEYS = [
  'background',
  'surface',
  'primary',
  'secondary',
  'accent',
  'text',
  'muted',
] as const satisfies readonly (keyof Palette)[];

export const PALETTE_LABELS: Record<keyof Palette, string> = {
  background: 'Page background',
  surface: 'Cards',
  primary: 'Primary (headings, buttons)',
  secondary: 'Secondary (soft fills)',
  accent: 'Accent (ornaments, highlights)',
  text: 'Body text',
  muted: 'Muted text',
};

export const BUTTON_STYLES = ['solid', 'outline', 'pill', 'soft', 'ghost'] as const;
export type ButtonStyle = (typeof BUTTON_STYLES)[number];

export const ANIMATION_LEVELS = ['none', 'subtle', 'lively'] as const;
export type AnimationLevel = (typeof ANIMATION_LEVELS)[number];

export const BACKGROUND_TYPES = ['solid', 'gradient', 'texture'] as const;
export type BackgroundType = (typeof BACKGROUND_TYPES)[number];

/** CSS/SVG background textures drawn over the palette background. */
export const TEXTURES = [
  { key: 'none', label: 'None' },
  { key: 'paper', label: 'Fine paper' },
  { key: 'linen', label: 'Linen weave' },
  { key: 'kraft', label: 'Kraft paper' },
  { key: 'dots', label: 'Soft dots' },
  { key: 'confetti', label: 'Confetti' },
  { key: 'palm', label: 'Palm shadows' },
  { key: 'banig', label: 'Banig weave' },
  { key: 'grid', label: 'Blueprint grid' },
  { key: 'deco', label: 'Art-deco fans' },
  { key: 'blush', label: 'Blush glow' },
] as const;
export type TextureKey = (typeof TEXTURES)[number]['key'];

/** Decorative ornament families (SVG) - each template has its own. */
export const ORNAMENTS = [
  { key: 'none', label: 'None' },
  { key: 'hairline', label: 'Fine hairlines' },
  { key: 'crown', label: 'Crown & sparkles' },
  { key: 'clouds', label: 'Watercolor clouds' },
  { key: 'floral', label: 'Rose & eucalyptus' },
  { key: 'emerald', label: 'Champagne linework' },
  { key: 'classic', label: 'Monogram & rules' },
  { key: 'leaf', label: 'Leaf garland' },
  { key: 'stars', label: 'Bow tie & stars' },
  { key: 'confetti', label: 'Balloons & confetti' },
  { key: 'deco', label: 'Art-deco fan' },
  { key: 'twine', label: 'Dried florals & twine' },
  { key: 'grid', label: 'Geometric marks' },
  { key: 'monstera', label: 'Monstera & hibiscus' },
  { key: 'capiz', label: 'Capiz & banderitas' },
] as const;
export type OrnamentKey = (typeof ORNAMENTS)[number]['key'];

export const FRAMES = [
  { key: 'none', label: 'None' },
  { key: 'hairline', label: 'Hairline' },
  { key: 'double', label: 'Double rule' },
  { key: 'dashed', label: 'Stitched (dashed)' },
  { key: 'deco', label: 'Art-deco corners' },
  { key: 'arch', label: 'Arched top' },
] as const;
export type FrameKey = (typeof FRAMES)[number]['key'];

export const OPENING_STYLES = [
  { key: 'stationery', label: 'Card & envelope (stationery)' },
  { key: 'envelope', label: 'Classic envelope (tap to open)' },
  { key: 'curtain', label: 'Curtain reveal' },
  { key: 'fade', label: 'Simple fade card' },
  { key: 'none', label: 'No opening screen' },
] as const;
export type OpeningStyle = (typeof OPENING_STYLES)[number]['key'];

export const CARD_STYLES = [
  { key: 'flat', label: 'Flat (no cards)' },
  { key: 'card', label: 'Soft cards' },
  { key: 'glass', label: 'Frosted glass' },
  { key: 'outlined', label: 'Outlined' },
] as const;
export type CardStyle = (typeof CARD_STYLES)[number]['key'];

export const SECTION_SPACINGS = [
  { key: 'compact', label: 'Compact' },
  { key: 'comfortable', label: 'Comfortable' },
  { key: 'airy', label: 'Airy' },
] as const;
export type SectionSpacing = (typeof SECTION_SPACINGS)[number]['key'];

export const DECORATION_TOGGLES = [
  { key: 'particles', label: 'Falling petals / confetti (lively animation only)' },
  { key: 'corners', label: 'Corner flourishes' },
  { key: 'dividers', label: 'Ornamental dividers between sections' },
] as const;
export type DecorationToggle = (typeof DECORATION_TOGGLES)[number]['key'];

// ---------------------------------------------------------------------------
// Stationery: the card + envelope guest experience (opening 'stationery').
// All artwork is original CSS/SVG.
// ---------------------------------------------------------------------------
export const LINER_PATTERNS = [
  { key: 'floral', label: 'Line-art florals' },
  { key: 'leaves', label: 'Botanical leaves' },
  { key: 'gingham', label: 'Gingham' },
  { key: 'confetti', label: 'Confetti' },
  { key: 'stripes', label: 'Stripes' },
  { key: 'damask', label: 'Damask' },
  { key: 'banig', label: 'Banig weave' },
  { key: 'dots', label: 'Polka dots' },
  { key: 'deco', label: 'Art-deco fans' },
  { key: 'stars', label: 'Stars & moon' },
  { key: 'bows', label: 'Ribbon bows' },
  { key: 'balloons', label: 'Balloons' },
  { key: 'solid', label: 'Solid' },
] as const;
export type LinerPattern = (typeof LINER_PATTERNS)[number]['key'];

export const STAMP_MOTIFS = [
  { key: 'flower', label: 'Flower' },
  { key: 'heart', label: 'Heart' },
  { key: 'crown', label: 'Crown' },
  { key: 'leaf', label: 'Leaf' },
  { key: 'star', label: 'Star' },
  { key: 'sun', label: 'Sun' },
  { key: 'balloon', label: 'Balloon' },
  { key: 'one', label: 'Number 1' },
  { key: 'cake', label: 'Birthday cake' },
  { key: 'teddy', label: 'Teddy bear' },
  { key: 'rainbow', label: 'Rainbow' },
  { key: 'butterfly', label: 'Butterfly' },
] as const;
export type StampMotif = (typeof STAMP_MOTIFS)[number]['key'];

export const TEXT_ALIGNS = [
  { key: 'left', label: 'Left' },
  { key: 'center', label: 'Center' },
  { key: 'right', label: 'Right' },
] as const;
export type TextAlign = (typeof TEXT_ALIGNS)[number]['key'];

export const MILESTONE_BADGES = [
  { key: 'none', label: 'None' },
  { key: 'one-crown', label: 'Crown "1"' },
  { key: 'one-floral', label: 'Floral "1"' },
  { key: 'one-balloons', label: 'Balloons "1"' },
  { key: 'one-ribbon', label: '"ONE" Ribbon' },
  { key: 'cake-candle', label: '1st Cake' },
  { key: 'teddy-one', label: 'Teddy "1"' },
  { key: 'rainbow-clouds', label: 'Rainbow & Clouds' },
] as const;
export type MilestoneBadge = (typeof MILESTONE_BADGES)[number]['key'];

export const CARD_ACCENTS = [
  { key: 'bunting', label: 'Bunting banner' },
  { key: 'balloons', label: 'Pastel balloons' },
  { key: 'confetti-burst', label: 'Confetti & stars' },
  { key: 'floral-garland', label: 'Floral garland' },
  { key: 'butterflies', label: 'Butterflies' },
  { key: 'stars-moon', label: 'Moon & stars' },
  { key: 'clouds-bows', label: 'Clouds & bows' },
  { key: 'hearts', label: 'Hearts' },
] as const;
export type CardAccent = (typeof CARD_ACCENTS)[number]['key'];

export const PAGE_DECORS = [
  { key: 'auto', label: 'Match card' },
  { key: 'clouds', label: 'Scattered clouds' },
  { key: 'stars', label: 'Stars & moon' },
  { key: 'balloons', label: 'Balloons' },
  { key: 'florals', label: 'Soft florals' },
  { key: 'confetti', label: 'Confetti' },
  { key: 'butterflies', label: 'Butterflies' },
  { key: 'none', label: 'None' },
] as const;
export type PageDecor = (typeof PAGE_DECORS)[number]['key'];

export const SEAL_STYLES = [
  { key: 'wax', label: 'Wax seal' },
  { key: 'sticker', label: 'Round sticker' },
  { key: 'none', label: 'No seal' },
] as const;
export type SealStyle = (typeof SEAL_STYLES)[number]['key'];

export const BACKDROPS = [
  { key: 'paper', label: 'Paper' },
  { key: 'linen', label: 'Linen' },
  { key: 'solid', label: 'Solid color' },
  { key: 'pattern', label: 'Liner pattern' },
] as const;
export type Backdrop = (typeof BACKDROPS)[number]['key'];

export const CARD_SHAPES = [
  { key: 'rectangle', label: 'Rectangle' },
  { key: 'rounded', label: 'Rounded corners' },
  { key: 'scalloped', label: 'Scalloped edge' },
  { key: 'arch', label: 'Arch top' },
] as const;
export type CardShape = (typeof CARD_SHAPES)[number]['key'];

export interface Stationery {
  /** envelope paper color */
  envelopeColor: string;
  liner: LinerPattern;
  /** liner background + ink colors */
  linerColor: string;
  linerInk: string;
  stamp: boolean;
  stampMotif: StampMotif;
  seal: SealStyle;
  sealColor: string;
  backdrop: Backdrop;
  backdropColor: string;
  cardShape: CardShape;
  /** card paper color */
  cardColor: string;
}

export const DEFAULT_STATIONERY: Stationery = {
  envelopeColor: '#E9DFD3',
  liner: 'floral',
  linerColor: '#FBF7F0',
  linerInk: '#C9A24A',
  stamp: true,
  stampMotif: 'flower',
  seal: 'wax',
  sealColor: '#B08A3E',
  backdrop: 'paper',
  backdropColor: '#F4EFE8',
  cardShape: 'rectangle',
  cardColor: '#FFFDF9',
};

export interface ThemeOptions {
  ornament: OrnamentKey;
  frame: FrameKey;
  opening: OpeningStyle;
  cardStyle: CardStyle;
  sectionSpacing: SectionSpacing;
  /** Corner radius of cards/images, px */
  radius: number;
  /** Text alignment on the card front and event page sections */
  textAlign?: TextAlign;
  /** Prominent 1st-birthday / celebration badge on the card front */
  milestoneBadge?: MilestoneBadge;
  /** Optional illustrated accent layers (up to 3) around the card */
  cardAccents?: CardAccent[];
  /** Scattered decorative elements along Page 2 left/right margins */
  pageDecor?: PageDecor;
  /** Card & envelope settings (used by the 'stationery' opening) */
  stationery?: Stationery;
}

export interface ThemeBackground {
  type: BackgroundType;
  /** solid: color, gradient: CSS gradient, texture: ignored (palette background used) */
  value: string;
  texture?: TextureKey;
}

/** Shape stored in templates.theme_json (camelCase, copied into theme_settings). */
export interface TemplateTheme {
  palette: Palette;
  fontPairPreset: string;
  buttonStyle: ButtonStyle;
  animationLevel: AnimationLevel;
  background: ThemeBackground;
  decorations: DecorationToggle[];
  options: ThemeOptions;
}

export const DEFAULT_THEME_OPTIONS: ThemeOptions = {
  ornament: 'hairline',
  frame: 'none',
  opening: 'stationery',
  cardStyle: 'card',
  sectionSpacing: 'comfortable',
  radius: 18,
  stationery: DEFAULT_STATIONERY,
};

/** Curated palettes for the theme editor (in addition to every template's palette). */
export const PALETTE_PRESETS: { key: string; label: string; palette: Palette }[] = [
  {
    key: 'blush-gold',
    label: 'Blush & gold',
    palette: {
      background: '#FFFAF5',
      surface: '#FFFFFF',
      primary: '#B84A77',
      secondary: '#FDE7EF',
      accent: '#C9A24A',
      text: '#5B3A4A',
      muted: '#8F6B7C',
    },
  },
  {
    key: 'ivory-navy',
    label: 'Ivory & navy',
    palette: {
      background: '#FFFDF8',
      surface: '#FFFFFF',
      primary: '#1F2F4D',
      secondary: '#EFE8D8',
      accent: '#B8975A',
      text: '#1F2433',
      muted: '#6B6F7B',
    },
  },
  {
    key: 'sage-cream',
    label: 'Sage & cream',
    palette: {
      background: '#F7F8F2',
      surface: '#FFFFFF',
      primary: '#55704F',
      secondary: '#DDE5D2',
      accent: '#C8954A',
      text: '#2E3A2B',
      muted: '#66725F',
    },
  },
  {
    key: 'midnight-gold',
    label: 'Midnight & gold',
    palette: {
      background: '#0E0D0B',
      surface: '#1A1815',
      primary: '#D4AF37',
      secondary: '#2A2620',
      accent: '#F1D78A',
      text: '#F5EFE0',
      muted: '#A79F8C',
    },
  },
  {
    key: 'terracotta',
    label: 'Terracotta & olive',
    palette: {
      background: '#F6EFE6',
      surface: '#FBF7F1',
      primary: '#9A5B3C',
      secondary: '#E4D3BF',
      accent: '#6E7B55',
      text: '#3B2A21',
      muted: '#7A6658',
    },
  },
  {
    key: 'lavender-mist',
    label: 'Lavender mist',
    palette: {
      background: '#F8F6FC',
      surface: '#FFFFFF',
      primary: '#6D5A9C',
      secondary: '#E6E0F4',
      accent: '#C49A6C',
      text: '#2F2A3D',
      muted: '#6F6884',
    },
  },
  {
    key: 'ocean',
    label: 'Ocean breeze',
    palette: {
      background: '#F3F8FA',
      surface: '#FFFFFF',
      primary: '#1F5F7A',
      secondary: '#D3E7EE',
      accent: '#E5A15A',
      text: '#16313D',
      muted: '#587480',
    },
  },
  {
    key: 'monochrome',
    label: 'Monochrome',
    palette: {
      background: '#FAFAF9',
      surface: '#FFFFFF',
      primary: '#1C1C1C',
      secondary: '#ECECEA',
      accent: '#8C8C88',
      text: '#1C1C1C',
      muted: '#6A6A66',
    },
  },
];
