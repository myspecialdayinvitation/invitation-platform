import {
  DEFAULT_RSVP,
  EMPTY_EVENT,
  sectionsFromTemplate,
  type EventInfo,
  type ProgramItemDraft,
  type RenderModel,
  type SectionInstance,
} from '@/features/invitations/model';
import { readSectionContent } from '@/features/sections/registry';
import { themeFromTemplate } from '@/features/theme/model';
import { SYSTEM_TEMPLATES, type SystemTemplate } from '@/lib/catalog/templates';
import { DEFAULT_TIME_ZONE, toZonedWallTime, zonedWallTimeToUtc } from '@/lib/time';

/**
 * Realistic sample content for template previews (gallery thumbnails, the
 * "/preview/template/:slug" page). Nothing here touches the database.
 */
type Groups = { role: string; names: string }[];

interface Persona {
  title: string;
  group: string;
  event: Partial<EventInfo>;
  startHour: number;
  hours: number;
  cover: { eyebrow: string; tapHint: string };
  hero: { eyebrow: string; subline: string };
  welcome: string;
  signature?: string;
  celebrantRole?: string[];
  program: [string, string, string?, string?][];
  colors: [string, string][];
  galleryTitle?: string;
  captions: string[];
  story?: { date: string; title: string; description: string }[];
  entourage?: Groups;
  sponsors?: Groups;
  faq?: [string, string][];
  gift?: string;
  menu?: { course: string; dishes: string }[];
  transport?: { title: string; description: string }[];
  thankYou?: string;
  footerNote?: string;
}

const MAKATI = { lat: 14.5547, lng: 121.0244 };

const WEDDING_FAQ: [string, string][] = [
  [
    'Can I bring a plus one?',
    'We have reserved seats in your honor. Your invitation shows how many seats are saved for you.',
  ],
  ['Are children welcome?', 'We love your little ones, but this will be an adults-only celebration.'],
  ['Is there parking at the venue?', 'Yes - free valet parking is available at the main entrance.'],
];

const PERSONAS: Record<string, Persona> = {
  'little-princess': {
    title: "Sofia's 1st Birthday",
    group: 'birthdays',
    event: {
      event_label: '1st Birthday',
      celebrant_name: 'Sofia',
      host_names: 'Mommy Anna & Daddy Mark',
      message:
        'Please join us for a royal celebration filled with love, laughter and cake as our little princess celebrates her very first birthday!',
      venue_name: 'The Garden Pavilion',
      address: '123 Rose Street, Makati City, Metro Manila',
      dress_code: 'Pink, white or gold attire',
      motif: 'Blush & gold',
      contact_name: 'Anna Santos',
      contact_phone: '+63 917 123 4567',
    },
    startHour: 15,
    hours: 4,
    cover: { eyebrow: 'A royal invitation awaits', tapHint: 'Tap the envelope to open' },
    hero: { eyebrow: "You're invited to celebrate", subline: 'Our little princess is turning ONE!' },
    welcome:
      'Please join us for a royal celebration filled with love, laughter and cake as our little princess celebrates her very first birthday!',
    celebrantRole: ['The birthday girl'],
    program: [
      ['3:00 PM', 'Guest arrival & welcome drinks'],
      ['3:30 PM', 'Royal games for the little ones', 'Bubble show and princess crafts'],
      ['4:30 PM', 'Cake cutting & Happy Birthday song'],
      ['5:00 PM', 'Dinner is served'],
    ],
    colors: [
      ['#F4A9C4', 'Blush'],
      ['#FFFFFF', 'White'],
      ['#C9A24A', 'Gold'],
    ],
    galleryTitle: "Our Princess's First Year",
    captions: ['Newborn', '1 month', '3 months', '6 months', '9 months', 'Almost one!'],
    gift: 'Your presence is the best gift. Should you wish to give, a contribution to Sofia’s first savings account would be lovely.',
    thankYou: 'Thank you for being part of Sofia’s first year. We can’t wait to celebrate with you!',
    footerNote: 'Your presence is the best gift',
  },
  'little-gentleman': {
    title: "Lucas's First Birthday",
    group: 'birthdays',
    event: {
      event_label: '1st Birthday',
      celebrant_name: 'Lucas',
      host_names: 'Bea & Paolo Mendoza',
      message:
        'Our little man is turning one! Join us for an afternoon of games, good food and lots of giggles.',
      venue_name: 'Blue Harbor Events Place',
      address: '45 Seaside Drive, Pasay City, Metro Manila',
      dress_code: 'Smart casual in blues and neutrals',
      contact_name: 'Bea Mendoza',
      contact_phone: '+63 918 555 0199',
    },
    startHour: 14,
    hours: 4,
    cover: { eyebrow: 'You are invited', tapHint: 'Tap to open' },
    hero: { eyebrow: 'Please join us as', subline: 'celebrates his very first birthday' },
    welcome:
      'Our little man is turning one! Join us for an afternoon of games, good food and lots of giggles.',
    celebrantRole: ['The birthday boy'],
    program: [
      ['2:00 PM', 'Welcome & photo booth'],
      ['2:45 PM', 'Magic show'],
      ['3:30 PM', 'Cake & candle'],
      ['4:00 PM', 'Snacks & party favors'],
    ],
    colors: [
      ['#9DB8D6', 'Powder blue'],
      ['#2E4A6B', 'Navy'],
      ['#D8C3A5', 'Tan'],
    ],
    captions: ['Hello world', 'First smile', 'Sitting up', 'First tooth', 'Crawling', 'First steps'],
    gift: 'Your presence is more than enough. If you wish to bring something, books for Lucas’s little library are much appreciated.',
    thankYou: 'Thank you for celebrating our little gentleman’s first milestone!',
    footerNote: 'See you at the party',
  },
  'pastel-dream': {
    title: 'Baby Reyes Shower',
    group: 'baby',
    event: {
      event_label: 'Baby shower',
      celebrant_name: 'Baby Reyes',
      host_names: 'Carla & Miguel Reyes',
      message:
        'A little one is on the way! Come shower the parents-to-be with love, laughter and sweet treats.',
      venue_name: 'Cloud Nine Tea Room',
      address: '8 Lavender Lane, Quezon City, Metro Manila',
      dress_code: 'Soft pastels',
      motif: 'Lilac, mint & blush',
      contact_name: 'Carla Reyes',
      contact_phone: '+63 917 222 3344',
    },
    startHour: 11,
    hours: 3,
    cover: { eyebrow: 'Something sweet is coming', tapHint: 'Tap to open' },
    hero: { eyebrow: 'A baby shower for', subline: 'A little one is on the way' },
    welcome:
      'A little one is on the way! Come shower the parents-to-be with love, laughter and sweet treats.',
    celebrantRole: ['Arriving this spring'],
    program: [
      ['11:00 AM', 'Welcome tea & pastries'],
      ['11:45 AM', 'Baby games', 'Guess the bump and baby bingo'],
      ['12:30 PM', 'Lunch'],
      ['1:30 PM', 'Wishes for baby'],
    ],
    colors: [
      ['#E9D8F4', 'Lilac'],
      ['#CFEDE3', 'Mint'],
      ['#F8D9E3', 'Blush'],
    ],
    captions: ['12 weeks', 'The nursery', 'First kicks', '30 weeks', 'Ready!', 'Tiny shoes'],
    gift: 'Carla and Miguel are registered at Baby Company. Diapers in all sizes are always welcome!',
    thankYou: 'Thank you for showering our little one with so much love.',
    footerNote: 'With love and cuddles',
  },
  'whimsical-birthday': {
    title: "Mateo's 5th Birthday Bash",
    group: 'birthdays',
    event: {
      event_label: '5th Birthday',
      celebrant_name: 'Mateo',
      host_names: 'The Cruz Family',
      message: "Balloons, cake and lots of fun - Mateo is turning FIVE and you're invited to the party!",
      venue_name: 'Funtastic Playhouse',
      address: '2F Fun Mall, Ortigas Center, Pasig City',
      dress_code: 'Come in your brightest colors!',
      contact_name: 'Liza Cruz',
      contact_phone: '+63 917 888 1212',
    },
    startHour: 13,
    hours: 3,
    cover: { eyebrow: "Let's party!", tapHint: 'Tap to open' },
    hero: { eyebrow: "Let's celebrate!", subline: 'is turning FIVE!' },
    welcome: "Balloons, cake and lots of fun - Mateo is turning FIVE and you're invited to the party!",
    celebrantRole: ['The birthday boy'],
    program: [
      ['1:00 PM', 'Play time & face painting'],
      ['2:00 PM', 'Party games', 'Pinata, musical chairs and a treasure hunt'],
      ['3:00 PM', 'Cake & Happy Birthday'],
      ['3:30 PM', 'Loot bags'],
    ],
    colors: [
      ['#D9473D', 'Red'],
      ['#FFC94A', 'Sunshine'],
      ['#2E9C91', 'Teal'],
    ],
    captions: ['Superhero day', 'Beach trip', 'First bike', 'Lego master', 'Best buds', 'Turning five'],
    gift: 'No gifts needed - just bring your biggest smile! If you insist, Mateo loves Lego and dinosaur books.',
    thankYou: 'Thank you for making Mateo’s birthday so much fun!',
    footerNote: 'See you there!',
  },
  'modern-luxury': {
    title: 'Alyssa at Eighteen',
    group: 'debut',
    event: {
      event_label: 'Debut',
      celebrant_name: 'Alyssa',
      host_names: 'Mr. & Mrs. Ramon Villanueva',
      message:
        'An evening of elegance as Alyssa steps into a new chapter. We would be honored by your presence.',
      venue_name: 'The Emerald Ballroom, Grand Manila Hotel',
      address: '1 Bonifacio High Street, Taguig City',
      dress_code: 'Black tie - emerald & champagne',
      motif: 'Emerald & champagne',
      contact_name: 'Ramon Villanueva',
      contact_phone: '+63 917 600 1818',
    },
    startHour: 18,
    hours: 5,
    cover: { eyebrow: 'You are cordially invited', tapHint: 'Open invitation' },
    hero: { eyebrow: 'An evening in honor of', subline: 'celebrates her debut' },
    welcome:
      'An evening of elegance as Alyssa steps into a new chapter. We would be honored by your presence.',
    celebrantRole: ['The debutante'],
    program: [
      ['6:00 PM', 'Cocktails'],
      ['7:00 PM', 'Entrance of the debutante'],
      ['7:30 PM', 'Dinner'],
      ['8:30 PM', '18 Roses & 18 Candles'],
      ['9:30 PM', 'Party'],
    ],
    colors: [
      ['#143530', 'Emerald'],
      ['#E6D3A3', 'Champagne'],
      ['#111111', 'Black'],
    ],
    captions: ['Sweet sixteen', 'Paris', 'Graduation', 'Family', 'Best friends', 'Eighteen'],
    thankYou: 'Thank you for being part of this unforgettable night.',
    footerNote: 'Kindly confirm your attendance',
  },
  'black-and-gold': {
    title: "Ricardo's 50th",
    group: 'birthdays',
    event: {
      event_label: '50th Birthday',
      celebrant_name: 'Ricardo',
      host_names: 'The Santos Family',
      message:
        'Fifty years of stories, laughter and good company. Join us for a black-tie evening to raise a glass.',
      venue_name: 'The Gilded Room, Manila Club',
      address: '6750 Ayala Avenue, Makati City',
      dress_code: 'Black tie',
      motif: 'Black & gold',
      contact_name: 'Elena Santos',
      contact_phone: '+63 917 505 0050',
    },
    startHour: 19,
    hours: 5,
    cover: { eyebrow: 'The pleasure of your company', tapHint: 'Open' },
    hero: { eyebrow: 'Fifty & fabulous', subline: 'A black-tie celebration' },
    welcome:
      'Fifty years of stories, laughter and good company. Join us for a black-tie evening to raise a glass.',
    celebrantRole: ['The man of the hour'],
    program: [
      ['7:00 PM', 'Champagne reception'],
      ['8:00 PM', 'Dinner'],
      ['9:00 PM', 'Toasts'],
      ['9:30 PM', 'Live jazz & dancing'],
    ],
    colors: [
      ['#0E0D0B', 'Black'],
      ['#D4AF37', 'Gold'],
    ],
    captions: ['1975', 'College', 'Wedding day', 'Dad', 'Adventures', 'Today'],
    thankYou: 'Thank you for fifty wonderful years of friendship.',
    footerNote: 'Black tie',
  },
  'garden-celebration': {
    title: "Bianca's Garden Party",
    group: 'party',
    event: {
      event_label: '30th Birthday',
      celebrant_name: 'Bianca',
      host_names: 'Bianca & friends',
      message:
        'Thirty looks good in the garden. Join me for an afternoon of sunshine, good food and great company.',
      venue_name: 'Casa Verde Gardens',
      address: 'Km 52 Aguinaldo Highway, Tagaytay City',
      dress_code: 'Garden chic - florals welcome',
      motif: 'Sage & sunlit cream',
      contact_name: 'Bianca Lim',
      contact_phone: '+63 917 303 3030',
    },
    startHour: 15,
    hours: 4,
    cover: { eyebrow: 'You are invited', tapHint: 'Open invitation' },
    hero: { eyebrow: 'Join us in the garden for', subline: 'turns thirty' },
    welcome:
      'Thirty looks good in the garden. Join me for an afternoon of sunshine, good food and great company.',
    program: [
      ['3:00 PM', 'Garden welcome & lemonade'],
      ['4:00 PM', 'Lawn games'],
      ['5:00 PM', 'Golden-hour dinner'],
      ['6:30 PM', 'Cake & acoustic set'],
    ],
    colors: [
      ['#A9BFA0', 'Sage'],
      ['#F3EBD8', 'Cream'],
      ['#E3B26A', 'Honey'],
    ],
    captions: ['Brunch club', 'Hiking', 'Road trip', 'Picnic', 'Sunsets', 'Friends'],
    thankYou: 'Thank you for growing another year with me.',
    footerNote: 'Bring your sunnies',
  },
  'tropical-celebration': {
    title: 'Nina’s Sunset Luau',
    group: 'party',
    event: {
      event_label: 'Birthday luau',
      celebrant_name: 'Nina',
      host_names: 'Nina Garcia',
      message: 'Sun, sea and a sunset luau - come celebrate with me by the beach!',
      venue_name: 'Coral Bay Beach Club',
      address: 'Station 1, Boracay, Malay, Aklan',
      dress_code: 'Beachy & bright',
      motif: 'Tropical brights',
      contact_name: 'Nina Garcia',
      contact_phone: '+63 917 707 2727',
    },
    startHour: 16,
    hours: 5,
    cover: { eyebrow: 'Aloha!', tapHint: 'Open invitation' },
    hero: { eyebrow: 'Sunset luau for', subline: 'turns 30 by the sea' },
    welcome: 'Sun, sea and a sunset luau - come celebrate with me by the beach!',
    program: [
      ['4:00 PM', 'Welcome leis & mocktails'],
      ['5:30 PM', 'Sunset toast'],
      ['6:00 PM', 'Beach barbecue'],
      ['8:00 PM', 'Fire dance & party'],
    ],
    colors: [
      ['#17654C', 'Palm'],
      ['#E8603F', 'Coral'],
      ['#F6C445', 'Sun'],
    ],
    captions: ['Island hopping', 'Sunset', 'Snorkeling', 'Beach day', 'Friends', 'Paradise'],
    thankYou: 'Thank you for bringing the sunshine!',
    footerNote: 'Flip-flops encouraged',
  },
  'modern-corporate': {
    title: 'Horizon Summit 2027',
    group: 'corporate',
    event: {
      event_label: 'Annual summit',
      host_names: 'Horizon Technologies Inc.',
      message:
        'Join leaders, builders and partners for a day of keynotes, workshops and conversations about what comes next.',
      venue_name: 'SMX Convention Center, Hall 3',
      address: 'Seashell Lane, Mall of Asia Complex, Pasay City',
      dress_code: 'Business casual',
      instructions: 'Registration opens at 8:00 AM. Please bring a valid ID and your QR ticket.',
      contact_name: 'Events team',
      contact_email: 'events@horizon.example',
      contact_phone: '+63 2 8888 1000',
    },
    startHour: 9,
    hours: 8,
    cover: { eyebrow: 'You are invited', tapHint: 'Open' },
    hero: {
      eyebrow: 'Annual summit',
      subline: 'Building what’s next - keynotes, workshops and partner sessions.',
    },
    welcome:
      'Join leaders, builders and partners for a day of keynotes, workshops and conversations about what comes next.',
    program: [
      ['9:00 AM', 'Opening keynote', 'The next decade of digital Philippines', 'Main hall'],
      ['10:30 AM', 'Breakout workshops', 'Product, data and design tracks', 'Rooms A-C'],
      ['12:30 PM', 'Networking lunch', undefined, 'Foyer'],
      ['2:00 PM', 'Panel: Scaling responsibly', undefined, 'Main hall'],
      ['4:30 PM', 'Closing remarks & cocktails'],
    ],
    colors: [],
    captions: ['Keynote', 'Workshops', 'Networking', 'Panel', 'Expo', 'Awards'],
    faq: [
      ['Is there Wi-Fi?', 'Yes - details are printed on your badge.'],
      ['Will sessions be recorded?', 'Keynotes are recorded and shared with attendees after the event.'],
      ['Is parking available?', 'Paid parking is available at the SMX and MOA parking buildings.'],
    ],
    transport: [
      {
        title: 'Shuttle service',
        description: 'Free shuttles from Ayala and BGC every 30 minutes from 7:00 AM.',
      },
      { title: 'Parking', description: 'SMX basement parking, Gate 2. Validated for attendees.' },
    ],
    footerNote: '© Horizon Technologies Inc.',
  },
  'filipino-traditional-celebration': {
    title: 'Pista ng San Isidro',
    group: 'fiesta',
    event: {
      event_label: 'Town fiesta',
      host_names: 'Pamilya Dela Cruz',
      message:
        'Halina’t makisalo! Join our family as we celebrate the feast of San Isidro Labrador with food, music and thanksgiving.',
      venue_name: 'Casa Dela Cruz Ancestral House',
      address: 'Calle Marcela Agoncillo, Taal, Batangas',
      dress_code: 'Filipiniana or barong encouraged',
      motif: 'Capiz cream, narra & gold',
      contact_name: 'Tita Remy Dela Cruz',
      contact_phone: '+63 917 456 7890',
    },
    startHour: 10,
    hours: 8,
    cover: { eyebrow: 'Inaanyayahan po kayo', tapHint: 'Buksan · Open' },
    hero: { eyebrow: 'Halina’t makisalo', subline: 'A family fiesta in honor of San Isidro Labrador' },
    welcome:
      'Halina’t makisalo! Join our family as we celebrate the feast of San Isidro Labrador with food, music and thanksgiving.',
    program: [
      ['10:00 AM', 'Banal na Misa', 'Thanksgiving mass', 'Basilica of St. Martin de Tours'],
      ['12:00 PM', 'Handaan', 'Lunch at the ancestral house'],
      ['3:00 PM', 'Parada at sayawan', 'Street procession and folk dances'],
      ['6:00 PM', 'Harana & salu-salo', 'Serenade and dinner'],
    ],
    colors: [
      ['#F4EBDD', 'Capiz'],
      ['#7E3424', 'Narra'],
      ['#B8862F', 'Gold'],
    ],
    captions: ['Banderitas', 'Procession', 'Lechon', 'Folk dance', 'Family', 'Kakanin'],
    sponsors: [
      { role: 'Hermano & Hermana Mayor', names: 'G. at Gng. Ernesto Dela Cruz' },
      { role: 'Mga Hermano', names: 'G. Jose Rizal Santos\nG. Andres Villanueva\nG. Emilio Ramos' },
      { role: 'Mga Hermana', names: 'Gng. Teresa Aquino\nGng. Corazon Bautista\nGng. Luz Mendoza' },
    ],
    menu: [
      { course: 'Pangunahing ulam', dishes: 'Lechon Batangas\nKare-kare\nAdobong dilaw' },
      { course: 'Pansit at kanin', dishes: 'Pancit Canton\nBringhe' },
      { course: 'Panghimagas', dishes: 'Leche flan\nSuman at bibingka\nKapeng barako' },
    ],
    footerNote: 'Maraming salamat po',
  },
};

function weddingPersona(
  slug: string,
  a: string,
  b: string,
  venue: string,
  address: string,
  extra: Partial<Persona> = {},
): Persona {
  return {
    title: `${a} & ${b}`,
    group: 'weddings',
    event: {
      event_label: 'Wedding',
      couple_name_1: a,
      couple_name_2: b,
      host_names: `${a} & ${b}`,
      message: 'Together with our families, we joyfully invite you to celebrate our marriage.',
      venue_name: venue,
      address,
      dress_code: 'Formal attire',
      contact_name: `${a}`,
      contact_phone: '+63 917 100 2000',
    },
    startHour: 15,
    hours: 6,
    cover: { eyebrow: 'Together with their families', tapHint: 'Tap to open' },
    hero: { eyebrow: 'We are getting married', subline: 'invite you to celebrate their wedding' },
    welcome:
      'Together with our families, we joyfully invite you to share in our happiness as we exchange vows and begin our life together.',
    signature: `${a} & ${b}`,
    celebrantRole: ['The bride', 'The groom'],
    program: [
      ['3:00 PM', 'Wedding ceremony'],
      ['4:30 PM', 'Cocktails & photos'],
      ['6:00 PM', 'Reception & dinner'],
      ['8:00 PM', 'First dance & party'],
    ],
    colors: [],
    captions: ['First date', 'Our first trip', 'The proposal', 'Family', 'Engagement', 'Forever'],
    story: [
      {
        date: '2018',
        title: 'We met',
        description: 'A rainy afternoon, one umbrella and a shared jeepney ride.',
      },
      { date: '2021', title: 'First trip together', description: 'Sunrise in Batanes - and we knew.' },
      { date: '2025', title: 'The proposal', description: 'On the same street where it all began.' },
    ],
    entourage: [
      { role: 'Maid of honor & best man', names: 'Andrea Lopez\nCarlo Reyes' },
      { role: 'Bridesmaids', names: 'Mia Santos\nJoy Tan\nKaren Uy' },
      { role: 'Groomsmen', names: 'Paolo Cruz\nMarco Lim\nJake Ong' },
    ],
    sponsors: [
      {
        role: 'Principal sponsors',
        names:
          'Mr. & Mrs. Antonio Reyes\nMr. & Mrs. Luis Garcia\nMr. & Mrs. Ramon Tan\nMr. & Mrs. Jose Bautista',
      },
    ],
    faq: WEDDING_FAQ,
    gift: 'Your presence is the greatest gift. Should you wish to bless us further, a monetary gift for our new home would be deeply appreciated.',
    thankYou: 'Thank you for your love and prayers. We can’t wait to celebrate with you.',
    footerNote: `#${a}And${b}${slug.length % 2 ? 'Forever' : 'SayIDo'}`,
    ...extra,
  };
}

PERSONAS['minimalist-elegance'] = weddingPersona(
  'minimalist-elegance',
  'Clara',
  'Daniel',
  'The White Hall',
  '88 Gallery Road, Bonifacio Global City, Taguig',
  {
    colors: [
      ['#EFEBE3', 'Ivory'],
      ['#A68A64', 'Taupe'],
      ['#2B2A28', 'Charcoal'],
    ],
  },
);
PERSONAS['floral-romance'] = weddingPersona(
  'floral-romance',
  'Isabel',
  'Rafael',
  'Hacienda Rosario Gardens',
  'Silang, Cavite',
  {
    colors: [
      ['#D8A7B1', 'Dusty rose'],
      ['#A7BFA9', 'Eucalyptus'],
      ['#F4E9E4', 'Blush'],
    ],
  },
);
PERSONAS['classic-wedding'] = weddingPersona(
  'classic-wedding',
  'Patricia',
  'Jose Miguel',
  'San Agustin Church',
  'General Luna Street, Intramuros, Manila',
  {
    colors: [
      ['#1F2F4D', 'Navy'],
      ['#F1EBDD', 'Ivory'],
      ['#A8874A', 'Antique gold'],
    ],
  },
);
PERSONAS['rustic-celebration'] = weddingPersona(
  'rustic-celebration',
  'Leah',
  'Marco',
  'The Barn at Fernwood',
  'Amadeo, Cavite',
  {
    colors: [
      ['#8E5236', 'Terracotta'],
      ['#6E7B55', 'Olive'],
      ['#E8D9C6', 'Oat'],
    ],
  },
);

/** Generic persona used for custom (DB) templates without a known slug. */
const GENERIC: Persona = {
  ...PERSONAS['garden-celebration']!,
  title: 'Our Celebration',
  event: { ...PERSONAS['garden-celebration']!.event, celebrant_name: 'Alex' },
  hero: { eyebrow: "You're invited to celebrate", subline: 'A day to remember' },
};

// ---------------------------------------------------------------------------
function futureStartIso(days: number, hour: number, tz: string): string {
  const day = toZonedWallTime(new Date(Date.now() + days * 86_400_000), tz).slice(0, 10);
  return zonedWallTimeToUtc(`${day}T${String(hour).padStart(2, '0')}:00`, tz).toISOString();
}

/** Hand-picked picsum.photos images per template mood (sample content only). */
const PHOTO_SETS: Record<string, number[]> = {
  'little-princess': [106, 82, 102, 360, 1080, 429],
  'little-gentleman': [1025, 237, 1062, 17, 1015, 431],
  'pastel-dream': [82, 152, 306, 493, 106, 1011],
  'whimsical-birthday': [1025, 1069, 102, 1080, 237, 488],
  'modern-luxury': [24, 175, 444, 431, 250, 416],
  'black-and-gold': [175, 452, 453, 24, 431, 250],
  'garden-celebration': [17, 112, 116, 106, 1043, 28],
  'tropical-celebration': [1015, 1011, 1001, 264, 1035, 1069],
  'modern-corporate': [20, 26, 376, 259, 453, 366],
  'filipino-traditional-celebration': [164, 292, 112, 452, 488, 1080],
  'minimalist-elegance': [129, 24, 416, 306, 1011, 82],
  'floral-romance': [106, 82, 360, 129, 152, 306],
  'classic-wedding': [129, 164, 24, 175, 1011, 416],
  'rustic-celebration': [112, 17, 116, 129, 431, 1043],
};
const HERO_IMAGES: Record<string, [number, string]> = {
  'little-princess': [106, 'circle'],
  'pastel-dream': [82, 'circle'],
  'floral-romance': [129, 'arch'],
  'rustic-celebration': [112, 'arch'],
  'garden-celebration': [17, 'circle'],
  'tropical-celebration': [1011, 'cover'],
};
const DEFAULT_PHOTOS = [17, 106, 129, 1011, 416, 82];
const img = (id: number, w = 800, h = 800) => `https://picsum.photos/id/${id}/${w}/${h}`;

function sampleContent(type: string, p: Persona, slug: string): Record<string, unknown> {
  switch (type) {
    case 'cover':
      return { eyebrow: p.cover.eyebrow, tapHint: p.cover.tapHint };
    case 'hero': {
      const h = HERO_IMAGES[slug];
      return {
        eyebrow: p.hero.eyebrow,
        subline: p.hero.subline,
        showDate: true,
        ...(h ? { image: img(h[0], 800, h[1] === 'circle' ? 800 : 1000), imageShape: h[1] } : {}),
      };
    }
    case 'welcome':
      return { body: p.welcome, signature: p.signature ?? '' };
    case 'celebrant': {
      const names = [p.event.couple_name_1, p.event.couple_name_2].filter(Boolean) as string[];
      const list = names.length ? names : p.event.celebrant_name ? [p.event.celebrant_name] : [];
      return {
        people: list.map((name, i) => ({
          name,
          role: p.celebrantRole?.[i] ?? '',
          photo: '',
          bio: '',
        })),
      };
    }
    case 'event_details':
      return { showCalendarButtons: true, showTimeZone: true };
    case 'countdown':
      return {};
    case 'venue':
      return { note: 'Free parking is available on site.', showMap: true, showDirections: true };
    case 'program':
      return { layout: 'timeline' };
    case 'dress_code':
      return { colors: p.colors.map(([color, label]) => ({ color, label })) };
    case 'gallery':
      return {
        layout: 'grid',
        images: p.captions.map((caption, i) => {
          const set = PHOTO_SETS[slug] ?? DEFAULT_PHOTOS;
          return { url: img(set[i % set.length] ?? 17), alt: caption, caption };
        }),
      };
    case 'love_story':
    case 'story':
    case 'timeline':
      return { items: (p.story ?? []).map((s) => ({ ...s, image: '' })) };
    case 'entourage':
      return { groups: p.entourage ?? [] };
    case 'sponsors':
      return { groups: p.sponsors ?? [] };
    case 'gift_registry':
      return { message: p.gift ?? '' };
    case 'faq':
      return { items: (p.faq ?? []).map(([question, answer]) => ({ question, answer })) };
    case 'menu':
      return { courses: p.menu ?? [] };
    case 'transportation':
      return { items: (p.transport ?? []).map((t) => ({ ...t, url: '', phone: '' })) };
    case 'thank_you':
      return {
        body: p.thankYou ?? 'Thank you for celebrating with us!',
        signature: p.event.host_names ?? '',
      };
    case 'footer':
      return { text: 'With love,', note: p.footerNote ?? '' };
    case 'music':
      return { source: 'musicbox', playOnOpen: true };
    case 'hashtag':
      return { hashtag: p.footerNote?.startsWith('#') ? p.footerNote : '' };
    default:
      return {};
  }
}

function buildModel(
  slug: string,
  persona: Persona,
  theme: RenderModel['theme'],
  sections: SectionInstance[],
): RenderModel {
  const tz = DEFAULT_TIME_ZONE;
  const start = futureStartIso(45, persona.startHour, tz);
  const end = new Date(new Date(start).getTime() + persona.hours * 3_600_000).toISOString();
  const event: EventInfo = {
    ...EMPTY_EVENT,
    ...persona.event,
    start_at: start,
    end_at: end,
    time_zone: tz,
    latitude: MAKATI.lat,
    longitude: MAKATI.lng,
  };
  const filled = sections.map((s, i) => ({
    ...s,
    id: `${slug}-${s.type}-${i}`,
    title: s.type === 'gallery' && persona.galleryTitle ? persona.galleryTitle : s.title,
    content: readSectionContent(s.type, { ...s.content, ...sampleContent(s.type, persona, slug) }),
  }));
  const program: ProgramItemDraft[] = persona.program.map(([time, title, description, location], i) => ({
    id: `${slug}-p-${i}`,
    time_label: time,
    title,
    description: description ?? null,
    location: location ?? null,
    image_url: null,
    image_media_id: null,
  }));
  return {
    invitation: {
      id: `sample-${slug}`,
      slug: `sample-${slug}`,
      title: persona.title,
      status: 'published',
      categoryGroup: persona.group,
    },
    event,
    theme,
    sections: filled,
    program,
    rsvp: { ...DEFAULT_RSVP },
  };
}

export function getSystemTemplate(slug: string): SystemTemplate | undefined {
  return SYSTEM_TEMPLATES.find((t) => t.slug === slug);
}

/** Sample invitation for one of the 14 system templates (unknown slug -> generic sample). */
export function sampleRenderModel(templateSlug: string, opts: { sections?: string[] } = {}): RenderModel {
  const tpl = getSystemTemplate(templateSlug);
  const persona = PERSONAS[templateSlug] ?? GENERIC;
  const theme = themeFromTemplate(tpl?.theme ?? {});
  const types = (
    tpl?.sections ?? ['hero', 'welcome', 'countdown', 'event_details', 'venue', 'footer']
  ).filter((t) => !opts.sections || opts.sections.includes(t));
  const sections = sectionsFromTemplate(types.map((type, order) => ({ type, order, visible: true })));
  return buildModel(templateSlug, persona, theme, sections);
}

/** Sample render for a custom (DB) template: its theme + section list, sample content. */
export function sampleRenderModelFrom(params: {
  templateSlug?: string;
  themeJson?: unknown;
  sectionsJson?: unknown;
  sections?: string[];
}): RenderModel {
  const slug = params.templateSlug ?? 'custom';
  const base = sampleRenderModel(slug, params.sections ? { sections: params.sections } : {});
  const theme = params.themeJson !== undefined ? themeFromTemplate(params.themeJson) : base.theme;
  const sections = base.sections;
  if (params.sectionsJson !== undefined) {
    const parsed = sectionsFromTemplate(params.sectionsJson).filter(
      (s) => !params.sections || params.sections.includes(s.type),
    );
    if (parsed.length) {
      const persona = PERSONAS[slug] ?? GENERIC;
      return buildModel(slug, persona, theme, parsed);
    }
  }
  return { ...base, theme, sections };
}

export const SAMPLE_TEMPLATE_SLUGS: readonly string[] = SYSTEM_TEMPLATES.map((t) => t.slug);
