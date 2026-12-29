/**
 * Canonical section types. The invitation renderer (M4/M7) maps each key to a
 * component. 16 essential + 21 optional, per the plan.
 * Keep free of path aliases: imported by scripts/generate-seed.ts.
 */
export interface SectionTypeDef {
  key: string;
  label: string;
  essential: boolean;
}

export const SECTION_TYPES = [
  // essential (16)
  { key: 'cover', label: 'Cover / envelope screen', essential: true },
  { key: 'hero', label: 'Hero', essential: true },
  { key: 'welcome', label: 'Welcome message', essential: true },
  { key: 'celebrant', label: 'Celebrant / couple profile', essential: true },
  { key: 'event_details', label: 'Event details', essential: true },
  { key: 'countdown', label: 'Countdown', essential: true },
  { key: 'venue', label: 'Venue', essential: true },
  { key: 'map', label: 'Map & directions', essential: true },
  { key: 'program', label: 'Program / schedule', essential: true },
  { key: 'dress_code', label: 'Dress code', essential: true },
  { key: 'rsvp', label: 'RSVP', essential: true },
  { key: 'gallery', label: 'Photo gallery', essential: true },
  { key: 'add_to_calendar', label: 'Add to calendar', essential: true },
  { key: 'faq', label: 'FAQ', essential: true },
  { key: 'contact', label: 'Contact the host', essential: true },
  { key: 'footer', label: 'Footer', essential: true },
  // optional (21)
  { key: 'love_story', label: 'Love story', essential: false },
  { key: 'timeline', label: 'Timeline / milestones', essential: false },
  { key: 'entourage', label: 'Entourage', essential: false },
  { key: 'parents', label: 'Parents', essential: false },
  { key: 'sponsors', label: 'Principal sponsors / godparents', essential: false },
  { key: 'gift_registry', label: 'Gift registry', essential: false },
  { key: 'monetary_gift', label: 'Monetary gift (e.g. GCash QR)', essential: false },
  { key: 'wishes', label: 'Wishes wall', essential: false },
  { key: 'video', label: 'Video', essential: false },
  { key: 'music', label: 'Background music', essential: false },
  { key: 'livestream', label: 'Livestream', essential: false },
  { key: 'accommodation', label: 'Accommodation', essential: false },
  { key: 'transportation', label: 'Transportation & parking', essential: false },
  { key: 'menu', label: 'Menu', essential: false },
  { key: 'hashtag', label: 'Event hashtag', essential: false },
  { key: 'social_feed', label: 'Social links', essential: false },
  { key: 'quote', label: 'Quote', essential: false },
  { key: 'scripture', label: 'Bible verse / scripture', essential: false },
  { key: 'thank_you', label: 'Thank-you note', essential: false },
  { key: 'qr_code', label: 'QR code', essential: false },
  { key: 'reminders', label: 'Reminders / house rules', essential: false },
  // added in M4
  { key: 'story', label: 'Our story / first-year story', essential: false },
  { key: 'ceremony', label: 'Ceremony details', essential: false },
  { key: 'reception', label: 'Reception details', essential: false },
  { key: 'custom_text', label: 'Custom text', essential: false },
  { key: 'custom_image', label: 'Custom image', essential: false },
  { key: 'custom_video', label: 'Custom video', essential: false },
] as const satisfies readonly SectionTypeDef[];

export type SectionTypeKey = (typeof SECTION_TYPES)[number]['key'];

const SECTION_KEYS: ReadonlySet<string> = new Set(SECTION_TYPES.map((s) => s.key));

export function isSectionTypeKey(key: string): key is SectionTypeKey {
  return SECTION_KEYS.has(key);
}

export function sectionLabel(key: string): string {
  return SECTION_TYPES.find((s) => s.key === key)?.label ?? key;
}
