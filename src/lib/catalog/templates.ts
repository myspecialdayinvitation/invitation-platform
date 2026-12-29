import type { FontPairKey } from './fontPairs.ts';
import type { SectionTypeKey } from './sectionTypes.ts';

/**
 * The 14 system templates. Creating an invitation COPIES theme + sections
 * from a template (no live link). Detailed visual polish arrives in M4.
 * Keep free of path aliases: imported by scripts/generate-seed.ts.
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

export interface TemplateTheme {
  palette: Palette;
  fontPairPreset: FontPairKey;
  buttonStyle: 'solid' | 'outline' | 'pill' | 'soft' | 'ghost';
  animationLevel: 'none' | 'subtle' | 'moderate' | 'rich';
  background: { type: 'solid' | 'gradient' | 'texture'; value: string };
  decorations: string[];
}

export interface SystemTemplate {
  slug: string;
  name: string;
  categorySlug: string;
  description: string;
  tags: string[];
  theme: TemplateTheme;
  sections: SectionTypeKey[];
}

const WEDDING_SECTIONS: SectionTypeKey[] = ['cover', 'hero', 'welcome', 'celebrant', 'love_story', 'countdown', 'event_details', 'venue', 'map', 'program', 'entourage', 'sponsors', 'dress_code', 'gallery', 'gift_registry', 'rsvp', 'faq', 'add_to_calendar', 'footer'];
const PARTY_SECTIONS: SectionTypeKey[] = ['cover', 'hero', 'welcome', 'celebrant', 'countdown', 'event_details', 'venue', 'map', 'program', 'dress_code', 'gallery', 'rsvp', 'add_to_calendar', 'footer'];
const KIDS_SECTIONS: SectionTypeKey[] = ['cover', 'hero', 'welcome', 'celebrant', 'countdown', 'event_details', 'venue', 'map', 'program', 'gallery', 'gift_registry', 'rsvp', 'add_to_calendar', 'music', 'thank_you', 'footer'];

export const SYSTEM_TEMPLATES: SystemTemplate[] = [
  {
    slug: 'minimalist-elegance', name: 'Minimalist Elegance', categorySlug: 'wedding',
    description: 'Generous white space, fine hairlines and a single warm accent.',
    tags: ['minimal', 'neutral', 'wedding', 'any'],
    theme: { palette: { background: '#FBFAF7', surface: '#FFFFFF', primary: '#2B2A28', secondary: '#E9E4DA', accent: '#A68A64', text: '#2B2A28', muted: '#7A756C' }, fontPairPreset: 'cormorant-montserrat', buttonStyle: 'outline', animationLevel: 'subtle', background: { type: 'solid', value: '#FBFAF7' }, decorations: ['hairline-frame'] },
    sections: WEDDING_SECTIONS,
  },
  {
    slug: 'pastel-dream', name: 'Pastel Dream', categorySlug: 'baby-shower',
    description: 'Soft blush, lilac and mint washes with dreamy watercolor edges.',
    tags: ['pastel', 'soft', 'baby', 'shower'],
    theme: { palette: { background: '#FDF7F9', surface: '#FFFFFF', primary: '#C98BA7', secondary: '#D9D3F0', accent: '#9FD5C4', text: '#4E4155', muted: '#8C7F93' }, fontPairPreset: 'great-vibes-quicksand', buttonStyle: 'pill', animationLevel: 'moderate', background: { type: 'gradient', value: 'linear-gradient(180deg,#FDF7F9 0%,#F3F0FB 100%)' }, decorations: ['watercolor-clouds'] },
    sections: KIDS_SECTIONS,
  },
  {
    slug: 'floral-romance', name: 'Floral Romance', categorySlug: 'wedding',
    description: 'Dusty rose blooms and eucalyptus greens framing every section.',
    tags: ['floral', 'romantic', 'wedding'],
    theme: { palette: { background: '#FCF8F5', surface: '#FFFFFF', primary: '#B76E79', secondary: '#E8D3CF', accent: '#7D9A84', text: '#3F2F33', muted: '#86737A' }, fontPairPreset: 'pinyon-script-josefin-sans', buttonStyle: 'pill', animationLevel: 'subtle', background: { type: 'texture', value: 'paper' }, decorations: ['floral-corners', 'eucalyptus-divider'] },
    sections: WEDDING_SECTIONS,
  },
  {
    slug: 'modern-luxury', name: 'Modern Luxury', categorySlug: 'debut',
    description: 'Deep emerald and champagne with crisp editorial typography.',
    tags: ['luxury', 'modern', 'debut', 'gala'],
    theme: { palette: { background: '#0F2A25', surface: '#163731', primary: '#E6D3A3', secondary: '#21463F', accent: '#C9A961', text: '#F4EFE4', muted: '#B9B3A3' }, fontPairPreset: 'bodoni-moda-jost', buttonStyle: 'solid', animationLevel: 'subtle', background: { type: 'solid', value: '#0F2A25' }, decorations: ['gold-hairline'] },
    sections: PARTY_SECTIONS,
  },
  {
    slug: 'classic-wedding', name: 'Classic Wedding', categorySlug: 'wedding',
    description: 'Ivory, navy and antique gold - timeless church-wedding formality.',
    tags: ['classic', 'formal', 'wedding'],
    theme: { palette: { background: '#FFFDF8', surface: '#FFFFFF', primary: '#1F2F4D', secondary: '#EFE8D8', accent: '#B8975A', text: '#1F2433', muted: '#6B6F7B' }, fontPairPreset: 'playfair-lato', buttonStyle: 'solid', animationLevel: 'subtle', background: { type: 'solid', value: '#FFFDF8' }, decorations: ['double-border', 'monogram'] },
    sections: WEDDING_SECTIONS,
  },
  {
    slug: 'garden-celebration', name: 'Garden Celebration', categorySlug: 'general-party',
    description: 'Fresh sage, sunlit cream and leafy illustrations for outdoor events.',
    tags: ['garden', 'outdoor', 'green'],
    theme: { palette: { background: '#F7F8F2', surface: '#FFFFFF', primary: '#5E7A57', secondary: '#DDE5D2', accent: '#D9A55B', text: '#2E3A2B', muted: '#6F7B69' }, fontPairPreset: 'dancing-script-nunito', buttonStyle: 'pill', animationLevel: 'moderate', background: { type: 'texture', value: 'linen' }, decorations: ['leaf-garland'] },
    sections: PARTY_SECTIONS,
  },
  {
    slug: 'little-princess', name: 'Little Princess', categorySlug: 'first-birthday',
    description: 'Blush pink, cream and gold with an envelope opener and music box - our signature first-birthday look.',
    tags: ['princess', 'pink', 'gold', 'baby', 'birthday'],
    theme: { palette: { background: '#FFFAF5', surface: '#FFFFFF', primary: '#D46A93', secondary: '#F8DCE6', accent: '#C9A24A', text: '#5B3A4A', muted: '#8F6B7C' }, fontPairPreset: 'great-vibes-quicksand', buttonStyle: 'pill', animationLevel: 'rich', background: { type: 'gradient', value: 'linear-gradient(180deg,#FFF3F7 0%,#FFFAF5 100%)' }, decorations: ['envelope', 'crown', 'sparkles', 'music-box'] },
    sections: KIDS_SECTIONS,
  },
  {
    slug: 'little-gentleman', name: 'Little Gentleman', categorySlug: 'first-birthday',
    description: 'Powder blue, navy and a touch of tan - bow ties and suspenders.',
    tags: ['boy', 'blue', 'baby', 'birthday'],
    theme: { palette: { background: '#F6F9FC', surface: '#FFFFFF', primary: '#2E4A6B', secondary: '#D6E4F0', accent: '#B08A5B', text: '#22344A', muted: '#6B7C8F' }, fontPairPreset: 'playfair-lato', buttonStyle: 'pill', animationLevel: 'moderate', background: { type: 'solid', value: '#F6F9FC' }, decorations: ['bow-tie', 'stars'] },
    sections: KIDS_SECTIONS,
  },
  {
    slug: 'whimsical-birthday', name: 'Whimsical Birthday', categorySlug: 'kids-birthday',
    description: 'Confetti brights on cream, playful shapes and bouncy motion.',
    tags: ['kids', 'colorful', 'fun', 'birthday'],
    theme: { palette: { background: '#FFF9EF', surface: '#FFFFFF', primary: '#F0645A', secondary: '#FFE3A3', accent: '#3BB5A8', text: '#3A2F45', muted: '#7F7489' }, fontPairPreset: 'fredoka-nunito', buttonStyle: 'soft', animationLevel: 'rich', background: { type: 'texture', value: 'confetti' }, decorations: ['confetti', 'balloons'] },
    sections: KIDS_SECTIONS,
  },
  {
    slug: 'black-and-gold', name: 'Black and Gold', categorySlug: 'milestone-birthday',
    description: 'Midnight black with gilded art-deco linework for black-tie nights.',
    tags: ['black', 'gold', 'formal', 'milestone'],
    theme: { palette: { background: '#0E0D0B', surface: '#1A1815', primary: '#D4AF37', secondary: '#2A2620', accent: '#F1D78A', text: '#F5EFE0', muted: '#A79F8C' }, fontPairPreset: 'cinzel-raleway', buttonStyle: 'outline', animationLevel: 'subtle', background: { type: 'solid', value: '#0E0D0B' }, decorations: ['art-deco-frame'] },
    sections: PARTY_SECTIONS,
  },
  {
    slug: 'rustic-celebration', name: 'Rustic Celebration', categorySlug: 'wedding',
    description: 'Kraft paper, terracotta and dried florals for barn and farm venues.',
    tags: ['rustic', 'earthy', 'wedding', 'outdoor'],
    theme: { palette: { background: '#F6EFE6', surface: '#FBF7F1', primary: '#9A5B3C', secondary: '#E4D3BF', accent: '#6E7B55', text: '#3B2A21', muted: '#806C5E' }, fontPairPreset: 'sacramento-lora', buttonStyle: 'solid', animationLevel: 'subtle', background: { type: 'texture', value: 'kraft' }, decorations: ['dried-florals', 'twine-divider'] },
    sections: WEDDING_SECTIONS,
  },
  {
    slug: 'modern-corporate', name: 'Modern Corporate', categorySlug: 'corporate-event',
    description: 'Clean slate and electric indigo with a structured, data-friendly layout.',
    tags: ['corporate', 'business', 'conference'],
    theme: { palette: { background: '#F7F8FA', surface: '#FFFFFF', primary: '#3A3FD8', secondary: '#E3E6F2', accent: '#13B5A6', text: '#151A2D', muted: '#5F6680' }, fontPairPreset: 'dm-serif-dm-sans', buttonStyle: 'solid', animationLevel: 'subtle', background: { type: 'solid', value: '#F7F8FA' }, decorations: ['grid-lines'] },
    sections: ['cover', 'hero', 'welcome', 'event_details', 'countdown', 'venue', 'map', 'program', 'dress_code', 'faq', 'transportation', 'rsvp', 'contact', 'add_to_calendar', 'footer'],
  },
  {
    slug: 'tropical-celebration', name: 'Tropical Celebration', categorySlug: 'general-party',
    description: 'Monstera greens, coral and sunshine for beach and resort events.',
    tags: ['tropical', 'beach', 'summer'],
    theme: { palette: { background: '#F4FBF7', surface: '#FFFFFF', primary: '#1F7A5C', secondary: '#CDEBDD', accent: '#FF7A59', text: '#163A2E', muted: '#5D7A6F' }, fontPairPreset: 'dancing-script-nunito', buttonStyle: 'pill', animationLevel: 'moderate', background: { type: 'texture', value: 'palm-shadows' }, decorations: ['monstera-leaves', 'hibiscus'] },
    sections: PARTY_SECTIONS,
  },
  {
    slug: 'filipino-traditional-celebration', name: 'Filipino Traditional Celebration', categorySlug: 'fiesta',
    description: 'Capiz-shell cream, narra wood and banig weave patterns honoring Filipino heritage.',
    tags: ['filipino', 'heritage', 'fiesta', 'traditional'],
    theme: { palette: { background: '#FBF6EC', surface: '#FFFDF8', primary: '#8C3B2A', secondary: '#EBDDC3', accent: '#D9A441', text: '#3A2418', muted: '#7D6553' }, fontPairPreset: 'libre-baskerville-source-sans', buttonStyle: 'solid', animationLevel: 'subtle', background: { type: 'texture', value: 'banig' }, decorations: ['banderitas', 'capiz-divider'] },
    sections: ['cover', 'hero', 'welcome', 'celebrant', 'countdown', 'event_details', 'venue', 'map', 'program', 'sponsors', 'dress_code', 'menu', 'gallery', 'rsvp', 'add_to_calendar', 'footer'],
  },
];
