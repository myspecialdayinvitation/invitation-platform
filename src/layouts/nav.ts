import {
  Bell,
  FolderTree,
  History,
  Images,
  LayoutDashboard,
  LayoutTemplate,
  MailOpen,
  Settings,
  Trash2,
  Users,
  type LucideIcon,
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
        ready: false,
        description: 'Create, duplicate, publish and archive invitations with the 6-step wizard.',
      },
      {
        label: 'Guests & RSVPs',
        to: '/admin/guests',
        icon: Users,
        milestone: 'M6',
        ready: false,
        description: 'Guest lists with unique codes, RSVP tracking, CSV import/export and check-in.',
      },
      {
        label: 'Media library',
        to: '/admin/media',
        icon: Images,
        milestone: 'M5',
        ready: false,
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
        ready: false,
        description: 'Browse and edit the 14 starter templates and the section library.',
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
        ready: false,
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
        ready: false,
        description: 'Restore or permanently delete removed invitations.',
      },
      {
        label: 'Settings',
        to: '/admin/settings',
        icon: Settings,
        milestone: 'M8',
        ready: false,
        description: 'Account, backups (export/restore) and integrations.',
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
