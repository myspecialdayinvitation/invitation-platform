import type { SectionTypeKey } from './sectionTypes.ts';

/**
 * Category groups + the built-in (system) categories seeded into
 * public.event_categories. Admins can add custom categories in the UI.
 * Keep free of path aliases: imported by scripts/generate-seed.ts.
 */
export const CATEGORY_GROUPS = [
  { key: 'birthdays', label: 'Birthdays' },
  { key: 'weddings', label: 'Weddings' },
  { key: 'family_religious', label: 'Family & Religious' },
  { key: 'academic_corporate', label: 'Academic & Corporate' },
  { key: 'other', label: 'Other' },
] as const;

export type CategoryGroupKey = (typeof CATEGORY_GROUPS)[number]['key'];

export function categoryGroupLabel(key: string): string {
  return CATEGORY_GROUPS.find((g) => g.key === key)?.label ?? key;
}

export interface SystemCategory {
  slug: string;
  name: string;
  group: CategoryGroupKey;
  icon: string; // lucide icon name
  description: string;
  sections: SectionTypeKey[];
}

const BASE: SectionTypeKey[] = [
  'cover',
  'hero',
  'event_details',
  'countdown',
  'venue',
  'map',
  'rsvp',
  'add_to_calendar',
  'footer',
];
const withBase = (...extra: SectionTypeKey[]): SectionTypeKey[] => {
  const all = [...BASE.slice(0, 2), ...extra.filter((e) => !BASE.includes(e)), ...BASE.slice(2)];
  return [...new Set(all)];
};

export const SYSTEM_CATEGORIES: SystemCategory[] = [
  // Birthdays
  {
    slug: 'first-birthday',
    name: '1st Birthday',
    group: 'birthdays',
    icon: 'cake',
    description: "Baby's first birthday celebration",
    sections: withBase(
      'welcome',
      'celebrant',
      'timeline',
      'program',
      'gallery',
      'gift_registry',
      'thank_you',
    ),
  },
  {
    slug: 'kids-birthday',
    name: 'Kids Birthday',
    group: 'birthdays',
    icon: 'party-popper',
    description: 'Birthday parties for children',
    sections: withBase('welcome', 'celebrant', 'program', 'dress_code', 'gallery', 'reminders'),
  },
  {
    slug: 'seventh-birthday',
    name: '7th Birthday',
    group: 'birthdays',
    icon: 'sparkles',
    description: 'The traditional 7th birthday milestone',
    sections: withBase('welcome', 'celebrant', 'program', 'dress_code', 'gallery', 'sponsors'),
  },
  {
    slug: 'debut',
    name: 'Debut (18th Birthday)',
    group: 'birthdays',
    icon: 'crown',
    description: '18 roses, 18 candles, 18 treasures',
    sections: withBase(
      'welcome',
      'celebrant',
      'program',
      'entourage',
      'dress_code',
      'gallery',
      'monetary_gift',
      'hashtag',
    ),
  },
  {
    slug: 'adult-birthday',
    name: 'Adult Birthday',
    group: 'birthdays',
    icon: 'gift',
    description: 'Birthday celebrations for adults',
    sections: withBase('welcome', 'celebrant', 'program', 'dress_code', 'gallery'),
  },
  {
    slug: 'milestone-birthday',
    name: 'Milestone Birthday',
    group: 'birthdays',
    icon: 'medal',
    description: '30th, 40th, 50th, 60th and beyond',
    sections: withBase('welcome', 'celebrant', 'timeline', 'program', 'dress_code', 'gallery', 'wishes'),
  },

  // Weddings
  {
    slug: 'wedding',
    name: 'Wedding',
    group: 'weddings',
    icon: 'heart',
    description: 'Wedding ceremony and reception',
    sections: withBase(
      'welcome',
      'celebrant',
      'love_story',
      'program',
      'entourage',
      'sponsors',
      'dress_code',
      'gallery',
      'gift_registry',
      'faq',
      'accommodation',
      'hashtag',
    ),
  },
  {
    slug: 'engagement-party',
    name: 'Engagement Party',
    group: 'weddings',
    icon: 'gem',
    description: 'Celebrate the proposal',
    sections: withBase('welcome', 'celebrant', 'love_story', 'program', 'dress_code', 'gallery'),
  },
  {
    slug: 'bridal-shower',
    name: 'Bridal Shower',
    group: 'weddings',
    icon: 'flower',
    description: 'Shower for the bride-to-be',
    sections: withBase('welcome', 'celebrant', 'program', 'gift_registry', 'dress_code'),
  },
  {
    slug: 'save-the-date',
    name: 'Save the Date',
    group: 'weddings',
    icon: 'calendar-heart',
    description: 'Early announcement before the formal invitation',
    sections: ['cover', 'hero', 'celebrant', 'countdown', 'add_to_calendar', 'footer'],
  },
  {
    slug: 'wedding-anniversary',
    name: 'Wedding Anniversary',
    group: 'weddings',
    icon: 'heart-handshake',
    description: 'Silver, golden and every anniversary',
    sections: withBase('welcome', 'celebrant', 'timeline', 'program', 'gallery'),
  },
  {
    slug: 'renewal-of-vows',
    name: 'Renewal of Vows',
    group: 'weddings',
    icon: 'infinity',
    description: 'Re-affirming the promise',
    sections: withBase('welcome', 'celebrant', 'love_story', 'program', 'sponsors', 'gallery'),
  },

  // Family & Religious
  {
    slug: 'baptism',
    name: 'Baptism / Christening',
    group: 'family_religious',
    icon: 'droplets',
    description: 'Christening and baptism celebrations',
    sections: withBase('welcome', 'celebrant', 'parents', 'sponsors', 'program', 'scripture', 'gallery'),
  },
  {
    slug: 'baby-shower',
    name: 'Baby Shower',
    group: 'family_religious',
    icon: 'baby',
    description: 'Welcoming the little one',
    sections: withBase('welcome', 'program', 'gift_registry', 'gallery'),
  },
  {
    slug: 'gender-reveal',
    name: 'Gender Reveal',
    group: 'family_religious',
    icon: 'circle-help',
    description: 'Boy or girl?',
    sections: withBase('welcome', 'program', 'dress_code', 'gallery'),
  },
  {
    slug: 'dedication',
    name: 'Child Dedication',
    group: 'family_religious',
    icon: 'hand-heart',
    description: 'Dedication ceremonies',
    sections: withBase('welcome', 'celebrant', 'parents', 'sponsors', 'scripture', 'program'),
  },
  {
    slug: 'first-communion',
    name: 'First Holy Communion',
    group: 'family_religious',
    icon: 'church',
    description: 'First communion celebrations',
    sections: withBase('welcome', 'celebrant', 'sponsors', 'scripture', 'program', 'gallery'),
  },
  {
    slug: 'confirmation',
    name: 'Confirmation',
    group: 'family_religious',
    icon: 'book-open',
    description: 'Confirmation celebrations',
    sections: withBase('welcome', 'celebrant', 'sponsors', 'scripture', 'program'),
  },
  {
    slug: 'housewarming',
    name: 'Housewarming',
    group: 'family_religious',
    icon: 'house',
    description: 'House blessing and housewarming',
    sections: withBase('welcome', 'program', 'transportation', 'gallery'),
  },
  {
    slug: 'family-reunion',
    name: 'Family Reunion',
    group: 'family_religious',
    icon: 'users',
    description: 'Bringing the family together',
    sections: withBase('welcome', 'program', 'accommodation', 'gallery', 'contact'),
  },
  {
    slug: 'memorial',
    name: 'Memorial Service',
    group: 'family_religious',
    icon: 'flame-kindling',
    description: 'In loving memory',
    sections: [
      'cover',
      'hero',
      'welcome',
      'celebrant',
      'event_details',
      'venue',
      'map',
      'program',
      'scripture',
      'livestream',
      'contact',
      'footer',
    ],
  },

  // Academic & Corporate
  {
    slug: 'graduation',
    name: 'Graduation',
    group: 'academic_corporate',
    icon: 'graduation-cap',
    description: 'Graduation parties and ceremonies',
    sections: withBase('welcome', 'celebrant', 'program', 'gallery', 'wishes'),
  },
  {
    slug: 'moving-up',
    name: 'Moving Up / Recognition',
    group: 'academic_corporate',
    icon: 'award',
    description: 'Recognition and moving-up rites',
    sections: withBase('welcome', 'program', 'gallery'),
  },
  {
    slug: 'corporate-event',
    name: 'Corporate Event',
    group: 'academic_corporate',
    icon: 'briefcase',
    description: 'Company events and gatherings',
    sections: withBase('welcome', 'program', 'dress_code', 'faq', 'transportation', 'contact'),
  },
  {
    slug: 'conference',
    name: 'Conference / Seminar',
    group: 'academic_corporate',
    icon: 'presentation',
    description: 'Talks, seminars and workshops',
    sections: withBase(
      'welcome',
      'program',
      'faq',
      'accommodation',
      'transportation',
      'livestream',
      'contact',
    ),
  },
  {
    slug: 'product-launch',
    name: 'Product Launch',
    group: 'academic_corporate',
    icon: 'rocket',
    description: 'Launches and unveilings',
    sections: withBase('welcome', 'program', 'video', 'livestream', 'contact'),
  },
  {
    slug: 'company-party',
    name: 'Company Party',
    group: 'academic_corporate',
    icon: 'wine',
    description: 'Year-end, Christmas and anniversary parties',
    sections: withBase('welcome', 'program', 'dress_code', 'menu', 'reminders'),
  },

  // Other
  {
    slug: 'general-party',
    name: 'General Party',
    group: 'other',
    icon: 'party-popper',
    description: 'Any celebration',
    sections: withBase('welcome', 'program', 'dress_code', 'gallery'),
  },
  {
    slug: 'class-reunion',
    name: 'Class Reunion',
    group: 'other',
    icon: 'school',
    description: 'Batch and alumni reunions',
    sections: withBase('welcome', 'program', 'gallery', 'contact'),
  },
  {
    slug: 'holiday-party',
    name: 'Holiday Party',
    group: 'other',
    icon: 'tree-pine',
    description: 'Christmas, New Year and holiday gatherings',
    sections: withBase('welcome', 'program', 'dress_code', 'menu'),
  },
  {
    slug: 'fiesta',
    name: 'Fiesta',
    group: 'other',
    icon: 'flag',
    description: 'Town and barangay fiestas',
    sections: withBase('welcome', 'program', 'menu', 'gallery'),
  },
  {
    slug: 'custom-event',
    name: 'Custom Event',
    group: 'other',
    icon: 'sparkle',
    description: 'Start from a blank structure',
    sections: [...BASE],
  },
];
