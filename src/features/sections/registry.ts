import type { z } from 'zod';
import { SECTION_TYPES, type SectionTypeKey } from '@/lib/catalog/sectionTypes';
import type { MediaRole } from '@/features/media/constants';
import { buildContentSchema, type FieldSpec, type ListFieldSpec, type ScalarFieldSpec } from './fields';

/**
 * Section library: one definition per section type. The renderer maps
 * `type` to a component; the wizard builds the edit form from `fields`.
 * Content that duplicates Event info (names, date, venue, dress code, contact)
 * is NOT stored here - sections read it from the event, and only hold extra
 * text/overrides.
 */
export type SectionAvailability =
  /** fully rendered on the public page */
  | 'ready'
  /** shown as a labelled placeholder in preview, hidden on the public page */
  | 'placeholder';

export interface SectionDef {
  type: SectionTypeKey;
  label: string;
  description: string;
  defaultTitle: string;
  fields: readonly FieldSpec[];
  /** Event info this section reads (shown as a hint in the editor). */
  usesEvent?: string;
  availability: SectionAvailability;
  /** Milestone that delivers the real feature, for placeholders. */
  milestone?: 'M7' | 'later';
  /** Only one instance makes sense (e.g. cover, music). */
  singleton?: boolean;
}

// ---------------------------------------------------------------------------
// Reusable field fragments
// ---------------------------------------------------------------------------
const t = (key: string, label: string, extra: Partial<ScalarFieldSpec> = {}): ScalarFieldSpec =>
  ({ kind: 'text', key, label, ...extra }) as ScalarFieldSpec;
const ta = (key: string, label: string, extra: Partial<ScalarFieldSpec> = {}): ScalarFieldSpec =>
  ({ kind: 'textarea', key, label, ...extra }) as ScalarFieldSpec;
const url = (key: string, label: string, hint?: string): ScalarFieldSpec => ({
  kind: 'url',
  key,
  label,
  placeholder: 'https://',
  ...(hint ? { hint } : {}),
});
const img = (key: string, label: string, role: MediaRole = 'other', aspect?: string): ScalarFieldSpec => ({
  kind: 'image',
  key,
  label,
  role,
  ...(aspect ? { aspect } : {}),
  placeholder: 'https://…/photo.jpg',
});
const vid = (key: string, label: string, role: MediaRole = 'video', hint?: string): ScalarFieldSpec => ({
  kind: 'video',
  key,
  label,
  role,
  placeholder: 'https://youtube.com/watch?v=…',
  ...(hint ? { hint } : {}),
});
const bool = (key: string, label: string, def: boolean): ScalarFieldSpec => ({
  kind: 'boolean',
  key,
  label,
  default: def,
});
const sel = (
  key: string,
  label: string,
  options: readonly { value: string; label: string }[],
  def: string,
): ScalarFieldSpec => ({ kind: 'select', key, label, options, default: def });
const list = (
  key: string,
  label: string,
  itemLabel: string,
  fields: ScalarFieldSpec[],
  max: number,
): ListFieldSpec => ({ kind: 'list', key, label, itemLabel, fields, max });

const intro = ta('intro', 'Introduction', { max: 1000, rows: 2 });
const timelineItems = list(
  'items',
  'Moments',
  'Moment',
  [
    t('date', 'Date or label', { max: 60, placeholder: 'e.g. June 2019' }),
    t('title', 'Title', { max: 120 }),
    ta('description', 'Description', { max: 1000, rows: 3 }),
    img('image', 'Photo'),
  ],
  20,
);
const namedGroups = list(
  'groups',
  'Groups',
  'Group',
  [
    t('role', 'Role / group', { max: 80, placeholder: 'e.g. Principal sponsors' }),
    ta('names', 'Names (one per line)', { max: 3000, rows: 4 }),
  ],
  20,
);
const infoCards = list(
  'items',
  'Items',
  'Item',
  [
    t('title', 'Title', { max: 120 }),
    ta('description', 'Details', { max: 1000, rows: 3 }),
    url('url', 'Link (optional)'),
    t('phone', 'Phone (optional)', { max: 40 }),
  ],
  12,
);
const placeDetails: ScalarFieldSpec[] = [
  t('time', 'Time', { max: 60, placeholder: 'e.g. 3:00 PM' }),
  t('venueName', 'Venue', { max: 160 }),
  t('address', 'Address', { max: 300 }),
  url('mapsUrl', 'Google Maps link'),
  ta('note', 'Notes', { max: 1000, rows: 2 }),
];

// ---------------------------------------------------------------------------
// Definitions
// ---------------------------------------------------------------------------
const DEFS: SectionDef[] = [
  {
    type: 'cover',
    label: 'Opening screen',
    description: 'Tap-to-open envelope, curtain or fade. Also unlocks music on phones.',
    defaultTitle: '',
    availability: 'ready',
    singleton: true,
    usesEvent: 'Title / names',
    fields: [
      t('eyebrow', 'Small text above', { max: 80, default: 'You are invited' }),
      t('headline', 'Headline', { max: 120, hint: 'Leave empty to use the celebrant or couple names.' }),
      t('tapHint', 'Tap hint', { max: 60, default: 'Tap to open' }),
      t('seal', 'Seal monogram', { max: 3, hint: 'Up to 3 characters, e.g. initials.' }),
      img('image', 'Cover photo (optional)', 'cover', 'cover'),
      img('logo', 'Logo or monogram image (optional)', 'logo', 'free'),
    ],
  },
  {
    type: 'hero',
    label: 'Hero banner',
    description: 'Big names, a photo and the date.',
    defaultTitle: '',
    availability: 'ready',
    singleton: true,
    usesEvent: 'Names, date',
    fields: [
      t('eyebrow', 'Small text above', { max: 80, default: "You're invited to celebrate" }),
      t('headline', 'Headline', { max: 120, hint: 'Leave empty to use the celebrant or couple names.' }),
      t('subline', 'Line below the names', { max: 160, placeholder: 'e.g. is turning ONE!' }),
      img('image', 'Photo', 'hero', 'hero'),
      sel(
        'imageShape',
        'Photo shape',
        [
          { value: 'circle', label: 'Circle' },
          { value: 'arch', label: 'Arch' },
          { value: 'rectangle', label: 'Rectangle' },
          { value: 'cover', label: 'Full-width banner' },
        ],
        'circle',
      ),
      bool('showDate', 'Show the date', true),
      img('background', 'Background photo (optional)', 'background', 'tall'),
      vid(
        'backgroundVideo',
        'Background video (optional)',
        'background',
        'Uploaded video only. Plays muted and looped; paused for visitors who prefer reduced motion or use data saver.',
      ),
    ],
  },
  {
    type: 'welcome',
    label: 'Invitation message',
    description: 'Your invitation wording.',
    defaultTitle: 'You are invited',
    availability: 'ready',
    usesEvent: 'Message (if this is empty)',
    fields: [
      ta('body', 'Message', { max: 4000, rows: 5, hint: 'Leave empty to use the message from Event info.' }),
      t('signature', 'Signed', { max: 160 }),
    ],
  },
  {
    type: 'celebrant',
    label: 'Celebrant / couple',
    description: 'Introduce the celebrant or the couple with photos.',
    defaultTitle: 'Meet the celebrant',
    availability: 'ready',
    usesEvent: 'Names (if no people are added)',
    fields: [
      list(
        'people',
        'People',
        'Person',
        [
          t('name', 'Name', { max: 120 }),
          t('role', 'Role', { max: 80, placeholder: 'e.g. The birthday girl' }),
          t('nickname', 'Nickname', { max: 60, placeholder: 'e.g. Little Princess' }),
          t('milestone', 'Age / milestone badge', { max: 60, placeholder: 'e.g. Turning 1!' }),
          img('photo', 'Photo', 'profile', 'profile'),
          ta('bio', 'Short bio', { max: 800, rows: 3 }),
          t('favorites', 'Favorite things (comma-separated)', {
            max: 200,
            placeholder: 'e.g. Strawberries, Music, Peek-a-boo',
          }),
          ta('funFact', 'Fun fact or highlight', { max: 300, rows: 2 }),
        ],
        6,
      ),
    ],
  },
  {
    type: 'event_details',
    label: 'Date & time',
    description: 'Date, time (in the event time zone) and add-to-calendar buttons.',
    defaultTitle: 'When',
    availability: 'ready',
    usesEvent: 'Start / end, time zone',
    fields: [
      ta('note', 'Extra note', { max: 600, rows: 2 }),
      bool('showCalendarButtons', 'Show Add to calendar buttons', true),
      bool('showTimeZone', 'Show time-zone label', true),
    ],
  },
  {
    type: 'countdown',
    label: 'Countdown',
    description: 'Live countdown to the start time.',
    defaultTitle: 'Counting the days',
    availability: 'ready',
    singleton: true,
    usesEvent: 'Start / end, time zone',
    fields: [
      t('liveMessage', 'Message while the event is happening', {
        max: 160,
        default: 'The celebration is happening now!',
      }),
      t('endedMessage', 'Message after the event', {
        max: 160,
        default: 'Thank you for celebrating with us!',
      }),
      bool('showSeconds', 'Show seconds', true),
    ],
  },
  {
    type: 'venue',
    label: 'Venue & location',
    description: 'Venue, address, embedded map and directions.',
    defaultTitle: 'Where',
    availability: 'ready',
    usesEvent: 'Venue, address, map link',
    fields: [
      ta('note', 'Directions / parking note', { max: 1000, rows: 2 }),
      img('image', 'Venue photo', 'other', 'classic'),
      bool('showMap', 'Show embedded map', true),
      bool('showDirections', 'Show Google Maps / Apple Maps / Waze buttons', true),
    ],
  },
  {
    type: 'map',
    label: 'Map & directions',
    description: 'Just the map and direction buttons.',
    defaultTitle: 'How to get there',
    availability: 'ready',
    usesEvent: 'Venue, address, map link',
    fields: [bool('showDirections', 'Show direction buttons', true)],
  },
  {
    type: 'program',
    label: 'Event program',
    description: 'Schedule of the day. Items are edited below.',
    defaultTitle: 'Program',
    availability: 'ready',
    singleton: true,
    fields: [
      intro,
      sel(
        'layout',
        'Layout',
        [
          { value: 'timeline', label: 'Timeline' },
          { value: 'list', label: 'Simple list' },
        ],
        'timeline',
      ),
    ],
  },
  {
    type: 'dress_code',
    label: 'Dress code',
    description: 'Attire guidance and color swatches.',
    defaultTitle: 'Dress code',
    availability: 'ready',
    usesEvent: 'Dress code, motif',
    fields: [
      ta('note', 'Extra guidance', { max: 1000, rows: 2 }),
      list(
        'colors',
        'Color swatches',
        'Color',
        [
          { kind: 'color', key: 'color', label: 'Color', default: '#E8C4CF' },
          t('label', 'Name', { max: 40 }),
        ],
        8,
      ),
    ],
  },
  {
    type: 'rsvp',
    label: 'RSVP',
    description: 'RSVP form (configured in step 5).',
    defaultTitle: 'Kindly RSVP',
    availability: 'ready',
    singleton: true,
    fields: [
      ta('intro', 'Introduction', { max: 600, rows: 2 }),
      bool('messengerEnabled', 'Allow guests to confirm via Messenger', false),
      t('messengerHandle', 'Messenger username or link', {
        max: 160,
        placeholder: 'e.g. anna.santos or m.me/anna.santos',
      }),
      t('messengerNote', 'Messenger helper note (optional)', {
        max: 240,
        placeholder: 'Prefer Facebook Messenger? Tap below to send us your reply.',
      }),
    ],
  },
  {
    type: 'gallery',
    label: 'Photo & video gallery',
    description: 'Framed collage, grid, carousel or slideshow with lightbox and videos.',
    defaultTitle: 'Gallery',
    availability: 'ready',
    fields: [
      sel(
        'layout',
        'Layout',
        [
          { value: 'collage', label: 'Framed collage' },
          { value: 'grid', label: 'Grid' },
          { value: 'carousel', label: 'Carousel' },
          { value: 'slideshow', label: 'Slideshow' },
        ],
        'collage',
      ),
      list(
        'images',
        'Photos',
        'Photo',
        [
          img('url', 'Photo', 'gallery', 'free'),
          t('alt', 'Description (for screen readers)', { max: 200 }),
          t('caption', 'Caption', { max: 200 }),
        ],
        40,
      ),
      list(
        'videos',
        'Videos (optional)',
        'Video',
        [
          vid('url', 'Video file or YouTube / Vimeo link'),
          t('title', 'Title', { max: 120 }),
          t('caption', 'Caption', { max: 200 }),
        ],
        12,
      ),
    ],
  },
  {
    type: 'add_to_calendar',
    label: 'Add to calendar',
    description: 'Google Calendar and Apple/Outlook (.ics) buttons on their own.',
    defaultTitle: 'Save the date',
    availability: 'ready',
    usesEvent: 'Start / end, venue',
    fields: [t('note', 'Note', { max: 200 })],
  },
  {
    type: 'faq',
    label: 'FAQ',
    description: 'Questions and answers.',
    defaultTitle: 'Good to know',
    availability: 'ready',
    fields: [
      list(
        'items',
        'Questions',
        'Question',
        [t('question', 'Question', { max: 200 }), ta('answer', 'Answer', { max: 1500, rows: 3 })],
        30,
      ),
    ],
  },
  {
    type: 'contact',
    label: 'Contact details',
    description: 'Who to contact with questions.',
    defaultTitle: 'Questions?',
    availability: 'ready',
    usesEvent: 'Contact person (if no people are added)',
    fields: [
      intro,
      list(
        'people',
        'Contacts',
        'Contact',
        [
          t('name', 'Name', { max: 120 }),
          t('role', 'Role', { max: 80 }),
          t('phone', 'Phone', { max: 40 }),
          t('email', 'Email', { max: 200 }),
        ],
        6,
      ),
    ],
  },
  {
    type: 'footer',
    label: 'Footer',
    description: 'Sign-off at the very bottom.',
    defaultTitle: '',
    availability: 'ready',
    singleton: true,
    usesEvent: 'Host names',
    fields: [
      t('text', 'Lead-in', { max: 120, default: 'With love,' }),
      t('signature', 'Signature', { max: 160, hint: 'Leave empty to use the host names.' }),
      t('note', 'Small print', { max: 200 }),
      img('logo', 'Logo (optional)', 'logo', 'free'),
      bool('showBrandCredit', 'Show “Made with My Special Day” badge', true),
      url('brandUrl', 'Studio link (optional — defaults to your homepage)'),
    ],
  },
  // ---------------- optional ----------------
  {
    type: 'love_story',
    label: 'Love story',
    description: 'How it all began, as a timeline.',
    defaultTitle: 'Our love story',
    availability: 'ready',
    fields: [intro, timelineItems],
  },
  {
    type: 'story',
    label: 'Our story / first-year story',
    description: 'A story told in moments - perfect for a first year.',
    defaultTitle: 'Our story',
    availability: 'ready',
    fields: [intro, timelineItems],
  },
  {
    type: 'timeline',
    label: 'Milestone timeline',
    description: 'Milestones with dates.',
    defaultTitle: 'Milestones',
    availability: 'ready',
    fields: [intro, timelineItems],
  },
  {
    type: 'entourage',
    label: 'Entourage',
    description: 'Bridesmaids, groomsmen, flower girls…',
    defaultTitle: 'The entourage',
    availability: 'ready',
    fields: [intro, namedGroups],
  },
  {
    type: 'parents',
    label: "Parents' / host's message",
    description: 'A message from the parents or hosts.',
    defaultTitle: 'A message from our family',
    availability: 'ready',
    fields: [ta('body', 'Message', { max: 3000, rows: 5 }), t('signature', 'Signed', { max: 200 })],
  },
  {
    type: 'sponsors',
    label: 'Principal sponsors',
    description: 'Ninongs and ninangs / godparents.',
    defaultTitle: 'Principal sponsors',
    availability: 'ready',
    fields: [intro, namedGroups],
  },
  {
    type: 'ceremony',
    label: 'Ceremony details',
    description: 'Ceremony time and place (if different from the main venue).',
    defaultTitle: 'The ceremony',
    availability: 'ready',
    fields: placeDetails,
  },
  {
    type: 'reception',
    label: 'Reception details',
    description: 'Reception time and place.',
    defaultTitle: 'The reception',
    availability: 'ready',
    fields: placeDetails,
  },
  {
    type: 'gift_registry',
    label: 'Gift registry / preferences',
    description: 'Gift wishes or registry links.',
    defaultTitle: 'Gift guide',
    availability: 'ready',
    fields: [
      ta('message', 'Message', { max: 1500, rows: 3 }),
      list(
        'items',
        'Registries / ideas',
        'Item',
        [
          t('label', 'Label', { max: 120 }),
          ta('description', 'Details', { max: 600, rows: 2 }),
          url('url', 'Link'),
        ],
        10,
      ),
    ],
  },
  {
    type: 'monetary_gift',
    label: 'Monetary gift',
    description: 'GCash / bank details with optional QR image.',
    defaultTitle: 'Monetary gift',
    availability: 'ready',
    fields: [
      ta('message', 'Message', { max: 1000, rows: 2 }),
      list(
        'accounts',
        'Accounts',
        'Account',
        [
          t('label', 'Method', { max: 60, placeholder: 'e.g. GCash' }),
          t('accountName', 'Account name', { max: 120 }),
          t('accountNumber', 'Account number', { max: 60 }),
          img('qrImage', 'QR code image', 'other', 'profile'),
        ],
        6,
      ),
    ],
  },
  {
    type: 'wishes',
    label: 'Wishes wall',
    description:
      'Guests leave short wishes; each one appears publicly only after you approve it (Guests → Wishes).',
    defaultTitle: 'Leave a wish',
    availability: 'ready',
    singleton: true,
    fields: [intro, bool('allowSubmissions', 'Let guests send new wishes', true)],
  },
  {
    type: 'video',
    label: 'Video gallery',
    description: 'Uploaded videos or YouTube / Vimeo links (never autoplay with sound).',
    defaultTitle: 'Watch',
    availability: 'ready',
    fields: [list('videos', 'Videos', 'Video', [vid('url', 'Video'), t('title', 'Title', { max: 160 })], 10)],
  },
  {
    type: 'custom_video',
    label: 'Custom video',
    description: 'A single featured or welcome video.',
    defaultTitle: '',
    availability: 'ready',
    fields: [vid('url', 'Video'), t('caption', 'Caption', { max: 200 })],
  },
  {
    type: 'music',
    label: 'Background music',
    description: 'Music box melody or your own audio link, with a mute button.',
    defaultTitle: '',
    availability: 'ready',
    singleton: true,
    fields: [
      sel(
        'source',
        'Music',
        [
          { value: 'musicbox', label: 'Built-in music box (Happy Birthday)' },
          { value: 'url', label: 'My own audio link (MP3)' },
        ],
        'musicbox',
      ),
      url('url', 'Audio link (MP3)', 'Only used when "My own audio link" is selected.'),
      bool('playOnOpen', 'Start when the guest opens the invitation', true),
    ],
  },
  {
    type: 'livestream',
    label: 'Livestream',
    description: 'Link for guests watching online.',
    defaultTitle: 'Watch live',
    availability: 'ready',
    fields: [
      url('url', 'Livestream link'),
      t('platform', 'Platform', { max: 60, placeholder: 'e.g. Facebook Live' }),
      ta('note', 'Note', { max: 600, rows: 2 }),
    ],
  },
  {
    type: 'accommodation',
    label: 'Accommodation',
    description: 'Hotels and places to stay.',
    defaultTitle: 'Where to stay',
    availability: 'ready',
    fields: [intro, infoCards],
  },
  {
    type: 'transportation',
    label: 'Transportation & parking',
    description: 'Shuttles, parking and getting around.',
    defaultTitle: 'Getting there',
    availability: 'ready',
    fields: [intro, infoCards],
  },
  {
    type: 'menu',
    label: 'Menu',
    description: 'What will be served.',
    defaultTitle: 'Menu',
    availability: 'ready',
    fields: [
      intro,
      list(
        'courses',
        'Courses',
        'Course',
        [t('course', 'Course', { max: 80 }), ta('dishes', 'Dishes (one per line)', { max: 1000, rows: 3 })],
        12,
      ),
    ],
  },
  {
    type: 'hashtag',
    label: 'Event hashtag',
    description: 'Hashtag for sharing photos.',
    defaultTitle: 'Share the love',
    availability: 'ready',
    fields: [
      t('hashtag', 'Hashtag', { max: 80, placeholder: '#SofiaTurnsOne' }),
      t('note', 'Note', { max: 200 }),
    ],
  },
  {
    type: 'social_feed',
    label: 'Social links',
    description: 'Links to social pages.',
    defaultTitle: 'Follow along',
    availability: 'ready',
    fields: [
      intro,
      list(
        'links',
        'Links',
        'Link',
        [
          sel(
            'platform',
            'Platform',
            [
              { value: 'facebook', label: 'Facebook' },
              { value: 'instagram', label: 'Instagram' },
              { value: 'tiktok', label: 'TikTok' },
              { value: 'youtube', label: 'YouTube' },
              { value: 'x', label: 'X' },
              { value: 'website', label: 'Website' },
            ],
            'facebook',
          ),
          url('url', 'Link'),
          t('label', 'Label (optional)', { max: 60 }),
        ],
        8,
      ),
    ],
  },
  {
    type: 'quote',
    label: 'Quote',
    description: 'A favorite quote.',
    defaultTitle: '',
    availability: 'ready',
    fields: [ta('text', 'Quote', { max: 800, rows: 3 }), t('author', 'Author', { max: 120 })],
  },
  {
    type: 'scripture',
    label: 'Bible verse',
    description: 'A verse or blessing.',
    defaultTitle: '',
    availability: 'ready',
    fields: [
      ta('text', 'Verse', { max: 1200, rows: 3 }),
      t('reference', 'Reference', { max: 80, placeholder: 'e.g. 1 Corinthians 13:4' }),
    ],
  },
  {
    type: 'thank_you',
    label: 'Closing message',
    description: 'A warm thank-you.',
    defaultTitle: 'Thank you',
    availability: 'ready',
    fields: [ta('body', 'Message', { max: 2000, rows: 3 }), t('signature', 'Signed', { max: 160 })],
  },
  {
    type: 'qr_code',
    label: 'QR code',
    description: 'Scannable code that opens this invitation (generated in the browser).',
    defaultTitle: 'Scan to share',
    availability: 'ready',
    singleton: true,
    fields: [t('note', 'Note', { max: 200 })],
  },
  {
    type: 'reminders',
    label: 'Reminders / house rules',
    description: 'Short bullet reminders.',
    defaultTitle: 'Gentle reminders',
    availability: 'ready',
    fields: [intro, list('items', 'Reminders', 'Reminder', [t('text', 'Reminder', { max: 200 })], 20)],
  },
  {
    type: 'custom_text',
    label: 'Custom text',
    description: 'Any heading and text.',
    defaultTitle: 'A note',
    availability: 'ready',
    fields: [
      ta('body', 'Text', { max: 4000, rows: 5 }),
      sel(
        'align',
        'Alignment',
        [
          { value: 'center', label: 'Centered' },
          { value: 'left', label: 'Left' },
        ],
        'center',
      ),
    ],
  },
  {
    type: 'custom_image',
    label: 'Custom image',
    description: 'A single image with caption.',
    defaultTitle: '',
    availability: 'ready',
    fields: [
      img('url', 'Image', 'other', 'free'),
      t('alt', 'Description (for screen readers)', { max: 200 }),
      t('caption', 'Caption', { max: 200 }),
      sel(
        'width',
        'Width',
        [
          { value: 'contained', label: 'Contained' },
          { value: 'full', label: 'Full width' },
        ],
        'contained',
      ),
    ],
  },
];

export const SECTION_DEFS: Record<SectionTypeKey, SectionDef> = Object.fromEntries(
  DEFS.map((d) => [d.type, d]),
) as Record<SectionTypeKey, SectionDef>;

// Every catalog type must have a definition (checked by a unit test too).
for (const s of SECTION_TYPES) {
  if (!SECTION_DEFS[s.key]) throw new Error(`Missing section definition for "${s.key}"`);
}

export const SECTION_DEF_LIST: SectionDef[] = SECTION_TYPES.map((s) => SECTION_DEFS[s.key]);

export function getSectionDef(type: string): SectionDef | undefined {
  return (SECTION_DEFS as Record<string, SectionDef | undefined>)[type];
}

const schemaCache = new Map<string, z.ZodType<Record<string, unknown>>>();
export function sectionContentSchema(type: string): z.ZodType<Record<string, unknown>> {
  let s = schemaCache.get(type);
  if (!s) {
    const def = getSectionDef(type);
    s = buildContentSchema(def?.fields ?? []) as unknown as z.ZodType<Record<string, unknown>>;
    schemaCache.set(type, s);
  }
  return s;
}

/** Validates content; on failure returns readable messages. */
export function validateSectionContent(
  type: string,
  content: unknown,
): { ok: true; data: Record<string, unknown> } | { ok: false; errors: string[] } {
  const r = sectionContentSchema(type).safeParse(content ?? {});
  if (r.success) return { ok: true, data: r.data };
  return { ok: false, errors: r.error.issues.map((i) => i.message) };
}

/**
 * Lenient read for rendering: invalid fields fall back to defaults so one bad
 * value never breaks a public page.
 */
export function readSectionContent(type: string, content: unknown): Record<string, unknown> {
  const r = sectionContentSchema(type).safeParse(content ?? {});
  if (r.success) return r.data;
  const empty = sectionContentSchema(type).safeParse({});
  const base = empty.success ? empty.data : {};
  const raw = (content && typeof content === 'object' ? content : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = { ...base };
  const def = getSectionDef(type);
  for (const f of def?.fields ?? []) {
    const one = buildContentSchema([f]).safeParse({ [f.key]: raw[f.key] });
    if (one.success) Object.assign(out, one.data as Record<string, unknown>);
  }
  return out;
}

/** Default content for a new section of `type`. */
export function defaultSectionContent(type: string): Record<string, unknown> {
  const r = sectionContentSchema(type).safeParse({});
  return r.success ? r.data : {};
}
