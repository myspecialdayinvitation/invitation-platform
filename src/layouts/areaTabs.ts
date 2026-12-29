import type { SubTab } from '@/components/ui/SubTabs';

/** Sub-tabs shown inside the My events, Guests and Designs areas. */
/** Status tabs of My events (Upcoming has its own page). */
export const EVENT_TABS: SubTab[] = [
  { label: 'All', to: '/admin/invitations' },
  { label: 'Drafts', to: '/admin/invitations/drafts' },
  { label: 'Live', to: '/admin/invitations/published' },
  { label: 'Upcoming', to: '/admin/upcoming' },
  { label: 'Archived', to: '/admin/invitations/archived' },
  { label: 'Trash', to: '/admin/trash' },
];

export const DESIGN_TABS: SubTab[] = [
  { label: 'Overview', to: '/admin/designs' },
  { label: 'Templates', to: '/admin/templates' },
  { label: 'Design library', to: '/admin/design' },
  { label: 'Reusable sections', to: '/admin/sections' },
  { label: 'Media library', to: '/admin/media', match: ['/admin/media'] },
];

export const GUEST_TABS: SubTab[] = [
  { label: 'Guest lists & replies', to: '/admin/guests' },
  { label: 'Wishes', to: '/admin/wishes' },
];
