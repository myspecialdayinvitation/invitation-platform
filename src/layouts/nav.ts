import {
  Bell,
  Blocks,
  CalendarClock,
  DatabaseBackup,
  FolderTree,
  Heart,
  History,
  Home,
  Images,
  LayoutTemplate,
  MailOpen,
  Palette,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react';

/** Top-level areas of the admin. Every page belongs to exactly one. */
export type NavSection = 'home' | 'events' | 'guests' | 'designs' | 'account';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  section: NavSection;
  /** Milestone in which the page ships. Pages not yet built render an honest placeholder. */
  milestone: string;
  ready: boolean;
  description: string;
}

/**
 * Every admin page that has a menu entry. The layout derives the top tabs,
 * the avatar menu, the mobile bottom bar and the mobile "More" sheet from
 * this list, so a page added here is reachable on every screen size.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Home',
    to: '/admin',
    icon: Home,
    section: 'home',
    milestone: 'M2',
    ready: true,
    description: 'Your upcoming celebrations, replies and next steps.',
  },
  {
    label: 'My events',
    to: '/admin/invitations',
    icon: MailOpen,
    section: 'events',
    milestone: 'M3',
    ready: true,
    description: 'Create, duplicate, publish and archive invitations with the 6-step wizard.',
  },
  {
    label: 'Upcoming events',
    to: '/admin/upcoming',
    icon: CalendarClock,
    section: 'events',
    milestone: 'M3',
    ready: true,
    description: 'Live invitations whose event is still ahead.',
  },
  {
    label: 'Guests',
    to: '/admin/guests',
    icon: Users,
    section: 'guests',
    milestone: 'M6',
    ready: true,
    description: 'Guest lists with unique codes, replies, CSV import/export and check-in.',
  },
  {
    label: 'Wishes',
    to: '/admin/wishes',
    icon: Heart,
    section: 'guests',
    milestone: 'M7',
    ready: true,
    description: 'Approve or hide wishes guests leave on the wishes wall. Only approved wishes are public.',
  },
  {
    label: 'Designs',
    to: '/admin/designs',
    icon: Sparkles,
    section: 'designs',
    milestone: 'M4',
    ready: true,
    description: 'Templates, colours and fonts, saved sections and your photos in one place.',
  },
  {
    label: 'Templates',
    to: '/admin/templates',
    icon: LayoutTemplate,
    section: 'designs',
    milestone: 'M4',
    ready: true,
    description: 'Browse the 14 starter templates and your own saved templates.',
  },
  {
    label: 'Design library',
    to: '/admin/design',
    icon: Palette,
    section: 'designs',
    milestone: 'M4',
    ready: true,
    description: 'Color palettes, font pairings and decorative styles.',
  },
  {
    label: 'Reusable sections',
    to: '/admin/sections',
    icon: Blocks,
    section: 'designs',
    milestone: 'M4',
    ready: true,
    description: 'Sections you saved from the builder, ready to insert into any invitation.',
  },
  {
    label: 'Media library',
    to: '/admin/media',
    icon: Images,
    section: 'designs',
    milestone: 'M5',
    ready: true,
    description: 'Upload photos and short videos, crop, caption and reuse them across invitations.',
  },
  {
    label: 'Account settings',
    to: '/admin/settings',
    icon: Settings,
    section: 'account',
    milestone: 'M6',
    ready: true,
    description: 'Integrations status, privacy and data retention, and session security.',
  },
  {
    label: 'Privacy & data',
    to: '/admin/settings#privacy',
    icon: ShieldCheck,
    section: 'account',
    milestone: 'M8',
    ready: true,
    description: 'Guest privacy, data retention and erasing personal data.',
  },
  {
    label: 'Backup',
    to: '/admin/backup',
    icon: DatabaseBackup,
    section: 'account',
    milestone: 'M8',
    ready: true,
    description:
      'Download a full backup (optionally with media), restore it, and recover deleted invitations.',
  },
  {
    label: 'Activity log',
    to: '/admin/activity',
    icon: History,
    section: 'account',
    milestone: 'M2',
    ready: true,
    description: 'Every admin change, recorded automatically.',
  },
  {
    label: 'Event categories',
    to: '/admin/categories',
    icon: FolderTree,
    section: 'account',
    milestone: 'M2',
    ready: true,
    description: 'Organise invitations by event type.',
  },
  {
    label: 'Notifications',
    to: '/admin/notifications',
    icon: Bell,
    section: 'account',
    milestone: 'M6',
    ready: true,
    description: 'Alerts such as new replies.',
  },
  {
    label: 'Trash',
    to: '/admin/trash',
    icon: Trash2,
    section: 'account',
    milestone: 'M3',
    ready: true,
    description: 'Restore or permanently delete removed invitations.',
  },
];

/** Desktop top tabs (and the matching mobile bottom-bar entries). */
export const PRIMARY_TABS: { label: string; to: string; section: NavSection }[] = [
  { label: 'Home', to: '/admin', section: 'home' },
  { label: 'My events', to: '/admin/invitations', section: 'events' },
  { label: 'Guests', to: '/admin/guests', section: 'guests' },
  { label: 'Designs', to: '/admin/designs', section: 'designs' },
];

/** Avatar menu (desktop) - account-level pages, in this order. */
export const ACCOUNT_LINKS: NavItem[] = [
  'Account settings',
  'Privacy & data',
  'Backup',
  'Activity log',
  'Event categories',
  'Trash',
].map((label) => NAV_ITEMS.find((i) => i.label === label)!);

/** Mobile "More" sheet: everything that is not on the bottom bar. */
export const MORE_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: 'Events & guests', items: pick(['Upcoming events', 'Wishes']) },
  { label: 'Designs', items: pick(['Templates', 'Design library', 'Reusable sections', 'Media library']) },
  {
    label: 'Account',
    items: pick([
      'Account settings',
      'Privacy & data',
      'Notifications',
      'Backup',
      'Activity log',
      'Event categories',
      'Trash',
    ]),
  },
];

function pick(labels: string[]): NavItem[] {
  return labels.map((label) => NAV_ITEMS.find((i) => i.label === label)!);
}

/** Paths whose pages belong to a section, beyond the items' own `to`. */
const SECTION_PREFIXES: [string, NavSection][] = [['/admin/designs', 'designs']];

export function findNavItem(pathname: string): NavItem | undefined {
  const clean = pathname.replace(/\/+$/, '') || '/admin';
  const items = NAV_ITEMS.filter((i) => !i.to.includes('#'));
  return (
    items.find((i) => i.to === clean) ??
    items
      .filter((i) => i.to !== '/admin' && clean.startsWith(`${i.to}/`))
      .sort((a, b) => b.to.length - a.to.length)[0]
  );
}

/** Which top-level area a path belongs to (drives the active tab). */
export function sectionForPath(pathname: string): NavSection {
  const clean = pathname.replace(/\/+$/, '') || '/admin';
  if (clean === '/admin') return 'home';
  if (clean === '/admin/trash') return 'events';
  for (const [prefix, section] of SECTION_PREFIXES)
    if (clean === prefix || clean.startsWith(`${prefix}/`)) return section;
  return findNavItem(clean)?.section ?? 'account';
}
