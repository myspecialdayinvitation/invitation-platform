import {
  Bell,
  Blocks,
  CalendarClock,
  DatabaseBackup,
  FolderTree,
  History,
  Images,
  LayoutDashboard,
  LayoutTemplate,
  MailOpen,
  Palette,
  Settings,
  Trash2,
  Users,
  type LucideIcon,
  Heart,
} from 'lucide-react';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Milestone in which the page ships. Pages not yet built render an honest placeholder. */
  milestone: string;
  ready: boolean;
  description: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      {
        label: 'Dashboard',
        to: '/admin',
        icon: LayoutDashboard,
        milestone: 'M2',
        ready: true,
        description: 'Key numbers and recent activity.',
      },
    ],
  },
  {
    label: 'Events',
    items: [
      {
        label: 'Invitations',
        to: '/admin/invitations',
        icon: MailOpen,
        milestone: 'M3',
        ready: true,
        description: 'Create, duplicate, publish and archive invitations with the 6-step wizard.',
      },
      {
        label: 'Upcoming events',
        to: '/admin/upcoming',
        icon: CalendarClock,
        milestone: 'M3',
        ready: true,
        description: 'Published invitations whose event is still ahead.',
      },
      {
        label: 'Guests & RSVPs',
        to: '/admin/guests',
        icon: Users,
        milestone: 'M6',
        ready: true,
        description: 'Guest lists with unique codes, RSVP tracking, CSV import/export and check-in.',
      },
      {
        label: 'Wishes',
        to: '/admin/wishes',
        icon: Heart,
        milestone: 'M7',
        ready: true,
        description:
          'Approve or hide wishes guests leave on the wishes wall. Only approved wishes are public.',
      },
      {
        label: 'Media library',
        to: '/admin/media',
        icon: Images,
        milestone: 'M5',
        ready: true,
        description: 'Upload photos and short videos, crop, caption and reuse them across invitations.',
      },
    ],
  },
  {
    label: 'Design',
    items: [
      {
        label: 'Templates',
        to: '/admin/templates',
        icon: LayoutTemplate,
        milestone: 'M4',
        ready: true,
        description: 'Browse the 14 starter templates and your own saved templates.',
      },
      {
        label: 'Design library',
        to: '/admin/design',
        icon: Palette,
        milestone: 'M4',
        ready: true,
        description: 'Color palettes, font pairings and decorative styles.',
      },
      {
        label: 'Reusable sections',
        to: '/admin/sections',
        icon: Blocks,
        milestone: 'M4',
        ready: true,
        description: 'Sections you saved from the builder, ready to insert into any invitation.',
      },
      {
        label: 'Event categories',
        to: '/admin/categories',
        icon: FolderTree,
        milestone: 'M2',
        ready: true,
        description: 'Organise invitations by event type.',
      },
    ],
  },
  {
    label: 'System',
    items: [
      {
        label: 'Notifications',
        to: '/admin/notifications',
        icon: Bell,
        milestone: 'M6',
        ready: true,
        description: 'Alerts such as new RSVPs.',
      },
      {
        label: 'Activity log',
        to: '/admin/activity',
        icon: History,
        milestone: 'M2',
        ready: true,
        description: 'Every admin change, recorded automatically.',
      },
      {
        label: 'Trash',
        to: '/admin/trash',
        icon: Trash2,
        milestone: 'M3',
        ready: true,
        description: 'Restore or permanently delete removed invitations.',
      },
      {
        label: 'Backup & recovery',
        to: '/admin/backup',
        icon: DatabaseBackup,
        milestone: 'M8',
        ready: true,
        description:
          'Download a full backup (optionally with media), restore it, and recover deleted invitations.',
      },
      {
        label: 'Settings',
        to: '/admin/settings',
        icon: Settings,
        milestone: 'M6',
        ready: true,
        description: 'Integrations status, privacy and data retention, and session security.',
      },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export function findNavItem(pathname: string): NavItem | undefined {
  const clean = pathname.replace(/\/+$/, '') || '/admin';
  return (
    NAV_ITEMS.find((i) => i.to === clean) ??
    NAV_ITEMS.filter((i) => i.to !== '/admin' && clean.startsWith(`${i.to}/`)).sort(
      (a, b) => b.to.length - a.to.length,
    )[0]
  );
}
