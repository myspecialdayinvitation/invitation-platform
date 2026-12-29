import { Check, Film, ImageIcon, LayoutGrid, List, Search, MonitorPlay } from 'lucide-react';
import { Badge } from '@/components/ui/Feedback';
import { cn, formatBytes, formatDateTime } from '@/lib/utils';
import type { MediaItem } from '@/lib/api/media';
import { activeUsage, formatDuration, itemLabel, type MediaFilters, type MediaTypeFilter } from './filters';

export type ViewMode = 'grid' | 'list';

export function MediaToolbar({
  filters,
  onFilters,
  view,
  onView,
  invitations,
  lockType = false,
}: {
  filters: MediaFilters;
  onFilters: (f: MediaFilters) => void;
  view: ViewMode;
  onView: (v: ViewMode) => void;
  invitations: { id: string; title: string }[];
  lockType?: boolean;
}) {
  const set = (p: Partial<MediaFilters>) => onFilters({ ...filters, ...p });
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="relative min-w-48 flex-1">
        <span className="sr-only">Search media</span>
        <Search
          className="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden
        />
        <input
          type="search"
          value={filters.search}
          onChange={(e) => set({ search: e.target.value })}
          placeholder="Search file name, caption…"
          className="border-line-strong bg-surface h-10 w-full rounded-xl border pr-3 pl-9 text-sm"
        />
      </label>
      {!lockType ? (
        <select
          aria-label="Type"
          value={filters.type}
          onChange={(e) => set({ type: e.target.value as MediaTypeFilter })}
          className="border-line-strong bg-surface h-10 rounded-xl border px-3 text-sm"
        >
          <option value="all">All types</option>
          <option value="image">Photos</option>
          <option value="video">Videos</option>
        </select>
      ) : null}
      <select
        aria-label="Used in invitation"
        value={filters.invitationId}
        onChange={(e) => set({ invitationId: e.target.value })}
        className="border-line-strong bg-surface h-10 max-w-56 rounded-xl border px-3 text-sm"
      >
        <option value="">Any invitation</option>
        {invitations.map((i) => (
          <option key={i.id} value={i.id}>
            {i.title}
          </option>
        ))}
      </select>
      <label className="text-ink-soft flex h-10 items-center gap-2 px-1 text-sm">
        <input
          type="checkbox"
          checked={filters.unusedOnly}
          onChange={(e) => set({ unusedOnly: e.target.checked })}
          className="accent-accent size-4"
        />
        Unused only
      </label>
      <div className="bg-sunken flex rounded-xl p-1" role="group" aria-label="View">
        <button
          type="button"
          aria-pressed={view === 'grid'}
          aria-label="Grid view"
          onClick={() => onView('grid')}
          className={cn('rounded-lg p-1.5', view === 'grid' ? 'bg-surface shadow-sm' : 'text-muted')}
        >
          <LayoutGrid className="size-4" />
        </button>
        <button
          type="button"
          aria-pressed={view === 'list'}
          aria-label="List view"
          onClick={() => onView('list')}
          className={cn('rounded-lg p-1.5', view === 'list' ? 'bg-surface shadow-sm' : 'text-muted')}
        >
          <List className="size-4" />
        </button>
      </div>
    </div>
  );
}

function KindIcon({ item }: { item: MediaItem }) {
  if (item.kind === 'embed') return <MonitorPlay className="size-3.5" aria-hidden />;
  if (item.kind === 'video') return <Film className="size-3.5" aria-hidden />;
  return <ImageIcon className="size-3.5" aria-hidden />;
}

function Preview({ item, className }: { item: MediaItem; className?: string }) {
  if (item.previewUrl) {
    return (
      <img
        src={item.previewUrl}
        alt={item.alt_text ?? ''}
        loading="lazy"
        decoding="async"
        className={cn('bg-sunken object-cover', className)}
      />
    );
  }
  return (
    <div className={cn('bg-sunken text-muted flex items-center justify-center', className)}>
      <KindIcon item={item} />
    </div>
  );
}

export function MediaGrid({
  items,
  view,
  selected,
  onToggle,
  onOpen,
  selectable = true,
}: {
  items: MediaItem[];
  view: ViewMode;
  selected: Set<string>;
  onToggle: (item: MediaItem) => void;
  onOpen: (item: MediaItem) => void;
  selectable?: boolean;
}) {
  if (view === 'list') {
    return (
      <div className="border-line overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-canvas text-muted text-left text-xs uppercase">
            <tr>
              {selectable ? (
                <th className="w-10 px-3 py-2">
                  <span className="sr-only">Select</span>
                </th>
              ) : null}
              <th className="px-3 py-2">File</th>
              <th className="hidden px-3 py-2 sm:table-cell">Type</th>
              <th className="hidden px-3 py-2 md:table-cell">Size</th>
              <th className="px-3 py-2">Used in</th>
              <th className="hidden px-3 py-2 lg:table-cell">Added</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-line border-t" data-testid="media-row">
                {selectable ? (
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      className="accent-accent size-4"
                      checked={selected.has(i.id)}
                      onChange={() => onToggle(i)}
                      aria-label={`Select ${itemLabel(i)}`}
                    />
                  </td>
                ) : null}
                <td className="px-3 py-2">
                  <button
                    type="button"
                    className="flex items-center gap-3 text-left"
                    onClick={() => onOpen(i)}
                  >
                    <Preview item={i} className="size-10 shrink-0 rounded-lg" />
                    <span className="text-ink line-clamp-2 font-medium">{itemLabel(i)}</span>
                  </button>
                </td>
                <td className="text-muted hidden px-3 py-2 sm:table-cell">
                  <span className="inline-flex items-center gap-1">
                    <KindIcon item={i} />{' '}
                    {i.kind === 'embed' ? 'Link' : i.kind === 'video' ? 'Video' : 'Photo'}
                  </span>
                </td>
                <td className="text-muted hidden px-3 py-2 md:table-cell">
                  {i.size_bytes ? formatBytes(i.size_bytes) : '-'}
                </td>
                <td className="px-3 py-2">
                  {activeUsage(i).length ? (
                    <Badge tone="accent">{activeUsage(i).length} invitation(s)</Badge>
                  ) : (
                    <Badge>Unused</Badge>
                  )}
                </td>
                <td className="text-muted hidden px-3 py-2 lg:table-cell">{formatDateTime(i.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {items.map((i) => {
        const isSel = selected.has(i.id);
        return (
          <li key={i.id} className="group relative" data-testid="media-tile">
            <button
              type="button"
              onClick={() => onOpen(i)}
              className={cn(
                'border-line bg-surface hover:shadow-card block w-full overflow-hidden rounded-xl border text-left transition-shadow',
                isSel && 'ring-accent ring-2',
              )}
              aria-label={`Open details for ${itemLabel(i)}`}
            >
              <div className="relative aspect-square">
                <Preview item={i} className="absolute inset-0 size-full" />
                {i.kind !== 'image' ? (
                  <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] text-white">
                    <KindIcon item={i} />
                    {i.kind === 'embed' ? 'Link' : formatDuration(i.duration_seconds) || 'Video'}
                  </span>
                ) : null}
              </div>
              <div className="px-2.5 py-2">
                <p className="text-ink truncate text-xs font-medium">{itemLabel(i)}</p>
                <p className="text-muted text-[11px]">
                  {activeUsage(i).length ? `Used in ${activeUsage(i).length}` : 'Unused'}
                </p>
              </div>
            </button>
            {selectable ? (
              <button
                type="button"
                role="checkbox"
                aria-checked={isSel}
                aria-label={`Select ${itemLabel(i)}`}
                onClick={() => onToggle(i)}
                className={cn(
                  'absolute top-2 right-2 flex size-7 items-center justify-center rounded-full border-2 transition-opacity',
                  isSel
                    ? 'bg-accent border-accent text-white'
                    : 'border-white bg-black/30 text-transparent opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100',
                )}
              >
                <Check className="size-4" />
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
