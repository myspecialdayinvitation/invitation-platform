import type { MediaItem } from '@/lib/api/media';

export type MediaTypeFilter = 'all' | 'image' | 'video';

export interface MediaFilters {
  search: string;
  type: MediaTypeFilter;
  /** invitation id, '' = any */
  invitationId: string;
  unusedOnly: boolean;
}

export const DEFAULT_FILTERS: MediaFilters = { search: '', type: 'all', invitationId: '', unusedOnly: false };

/** Videos include uploaded files and YouTube/Vimeo embeds. */
export function isVideoItem(i: Pick<MediaItem, 'kind'>): boolean {
  return i.kind === 'video' || i.kind === 'embed';
}

export function activeUsage(i: MediaItem) {
  return i.usedBy.filter((u) => !u.deleted);
}

export function filterMedia(items: readonly MediaItem[], f: MediaFilters): MediaItem[] {
  const q = f.search.trim().toLowerCase();
  return items.filter((i) => {
    if (f.type === 'image' && i.kind !== 'image') return false;
    if (f.type === 'video' && !isVideoItem(i)) return false;
    if (f.invitationId && !i.usedBy.some((u) => u.invitation_id === f.invitationId)) return false;
    if (f.unusedOnly && activeUsage(i).length > 0) return false;
    if (q) {
      const hay = [i.original_name, i.caption, i.alt_text, i.embed_url, i.mime_type]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/** Invitations that appear in the library's usage data (for the filter). */
export function invitationOptions(items: readonly MediaItem[]): { id: string; title: string }[] {
  const m = new Map<string, string>();
  for (const i of items) for (const u of i.usedBy) m.set(u.invitation_id, u.title);
  return [...m.entries()]
    .map(([id, title]) => ({ id, title }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function itemLabel(item: Pick<MediaItem, 'caption' | 'original_name' | 'kind'>): string {
  return item.caption || item.original_name || (item.kind === 'embed' ? 'Embedded video' : 'Untitled');
}
