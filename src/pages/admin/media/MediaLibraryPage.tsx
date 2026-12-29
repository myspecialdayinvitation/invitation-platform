import { useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Images, Link2, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { SubTabs } from '@/components/ui/SubTabs';
import { DESIGN_TABS } from '@/layouts/areaTabs';
import { TextField } from '@/components/ui/Field';
import { useAsync } from '@/hooks/useAsync';
import { addEmbed, deleteMedia, listMedia, MediaInUseError, type MediaItem } from '@/lib/api/media';
import { toAppError } from '@/lib/errors';
import { cn, formatBytes } from '@/lib/utils';
import { DEFAULT_FILTERS, filterMedia, invitationOptions, type MediaFilters } from '@/features/media/filters';
import { MediaGrid, MediaToolbar, type ViewMode } from '@/features/media/MediaGrid';
import { MediaDetailsDrawer } from '@/features/media/MediaDetailsDrawer';
import { Dropzone, UploadQueueList } from '@/features/media/UploadPanel';
import { useUploadQueue } from '@/features/media/useUploadQueue';

type Tab = 'all' | 'photos' | 'videos' | 'uploads';

const TABS: { key: Tab; label: string; to: string }[] = [
  { key: 'all', label: 'Media library', to: '/admin/media' },
  { key: 'photos', label: 'Photos', to: '/admin/media/photos' },
  { key: 'videos', label: 'Videos', to: '/admin/media/videos' },
  { key: 'uploads', label: 'Uploads', to: '/admin/media/uploads' },
];

function tabFromPath(pathname: string): Tab {
  if (pathname.endsWith('/photos')) return 'photos';
  if (pathname.endsWith('/videos')) return 'videos';
  if (pathname.endsWith('/uploads')) return 'uploads';
  return 'all';
}

export function MediaLibraryPage() {
  const tab = tabFromPath(useLocation().pathname);
  const result = useAsync(() => listMedia(), []);
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const all = useMemo(() => items ?? result.data ?? [], [items, result.data]);
  const [openedAt] = useState(() => Date.now());
  const [filters, setFilters] = useState<MediaFilters>(DEFAULT_FILTERS);
  const [view, setView] = useState<ViewMode>('grid');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [embedOpen, setEmbedOpen] = useState(false);
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const upsert = (item: MediaItem) =>
    setItems((prev) => {
      const list = prev ?? result.data ?? [];
      return list.some((i) => i.id === item.id)
        ? list.map((i) => (i.id === item.id ? item : i))
        : [item, ...list];
    });
  const removeLocal = (ids: string[]) =>
    setItems((prev) => (prev ?? result.data ?? []).filter((i) => !ids.includes(i.id)));

  const queue = useUploadQueue(upsert);

  const effective: MediaFilters = {
    ...filters,
    type: tab === 'photos' ? 'image' : tab === 'videos' ? 'video' : filters.type,
  };
  const { search, type, invitationId, unusedOnly } = effective;
  const shown = useMemo(() => {
    const base = filterMedia(all, { search, type, invitationId, unusedOnly });
    if (tab !== 'uploads') return base;
    const recent = new Set(queue.entries.map((e) => e.item?.id).filter(Boolean));
    return base.filter(
      (i) => recent.has(i.id) || openedAt - new Date(i.created_at).getTime() < 7 * 86400_000,
    );
  }, [all, search, type, invitationId, unusedOnly, tab, queue.entries, openedAt]);
  const invitations = useMemo(() => invitationOptions(all), [all]);
  const openItem = all.find((i) => i.id === openId) ?? null;
  const totalBytes = all.reduce((s, i) => s + (i.size_bytes ?? 0), 0);

  const toggle = (i: MediaItem) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(i.id)) n.delete(i.id);
      else n.add(i.id);
      return n;
    });

  const bulkDelete = async () => {
    setBulkBusy(true);
    const ok: string[] = [];
    const blocked: string[] = [];
    for (const id of selected) {
      const item = all.find((i) => i.id === id);
      if (!item) continue;
      try {
        await deleteMedia(item);
        ok.push(id);
      } catch (err) {
        blocked.push(
          `${item.original_name ?? 'File'}: ${err instanceof MediaInUseError ? 'in use' : toAppError(err).message}`,
        );
      }
    }
    removeLocal(ok);
    setSelected(new Set());
    setBulkBusy(false);
    setBulkConfirm(false);
    if (ok.length) toast.success(`Deleted ${ok.length} file(s)`);
    if (blocked.length)
      toast.error(`${blocked.length} file(s) were not deleted`, {
        description: blocked.slice(0, 5).join(' · '),
        duration: 10000,
      });
  };

  const uploadArea = (
    <Card className="space-y-4 p-4 sm:p-5">
      <Dropzone onFiles={queue.add} />
      <UploadQueueList entries={queue.entries} onRetry={queue.retry} onClear={queue.clearFinished} />
    </Card>
  );

  return (
    <>
      <PageHeader
        title="Media library"
        description={`Photos and videos for your invitations · ${all.length} file(s), ${formatBytes(totalBytes)}`}
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Link2 className="size-4" />}
              onClick={() => setEmbedOpen(true)}
            >
              Add YouTube / Vimeo
            </Button>
            {tab !== 'uploads' ? (
              <Button icon={<Upload className="size-4" />} onClick={() => setShowUpload((v) => !v)}>
                Upload
              </Button>
            ) : null}
          </>
        }
      />
      <SubTabs label="Designs" tabs={DESIGN_TABS} />
      <nav className="border-line mb-5 flex gap-1 overflow-x-auto border-b" aria-label="Media sections">
        {TABS.map((t) => (
          <NavLink
            key={t.key}
            to={t.to}
            end
            className={({ isActive }) =>
              cn(
                '-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap',
                isActive ? 'border-accent text-accent' : 'text-muted hover:text-ink border-transparent',
              )
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>

      <div className="space-y-5">
        {tab === 'uploads' || showUpload ? uploadArea : null}

        <MediaToolbar
          filters={effective}
          onFilters={setFilters}
          view={view}
          onView={setView}
          invitations={invitations}
          lockType={tab === 'photos' || tab === 'videos'}
        />

        {selected.size ? (
          <div
            className="bg-accent-soft flex flex-wrap items-center gap-3 rounded-xl px-4 py-2 text-sm"
            role="status"
          >
            <span className="text-accent-ink font-medium">{selected.size} selected</span>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set(shown.map((i) => i.id)))}>
              Select all shown
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
            <Button
              size="sm"
              variant="danger"
              className="ml-auto"
              icon={<Trash2 className="size-3.5" />}
              onClick={() => setBulkConfirm(true)}
            >
              Delete selected
            </Button>
          </div>
        ) : null}

        {result.status === 'error' && !result.data ? (
          <ErrorState message={result.error.message} onRetry={result.reload} />
        ) : result.status === 'loading' && !result.data && !items ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="aspect-square h-auto rounded-xl" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Images className="size-5" />}
              title={all.length ? 'Nothing matches these filters' : 'Your library is empty'}
              description={
                all.length
                  ? 'Try another search or clear the filters.'
                  : 'Upload photos or short videos, or add a YouTube/Vimeo link. They can then be used in any invitation.'
              }
            />
          </Card>
        ) : (
          <MediaGrid
            items={shown}
            view={view}
            selected={selected}
            onToggle={toggle}
            onOpen={(i) => setOpenId(i.id)}
          />
        )}
      </div>

      <MediaDetailsDrawer
        item={openItem}
        onClose={() => setOpenId(null)}
        onChanged={upsert}
        onDeleted={(id) => {
          removeLocal([id]);
          setOpenId(null);
        }}
      />
      <EmbedDialog open={embedOpen} onClose={() => setEmbedOpen(false)} onAdded={upsert} />
      <ConfirmDialog
        open={bulkConfirm}
        title={`Delete ${selected.size} file(s)?`}
        description="Files used by active invitations are skipped and listed afterwards. This cannot be undone."
        confirmLabel="Delete"
        loading={bulkBusy}
        onConfirm={() => void bulkDelete()}
        onClose={() => setBulkConfirm(false)}
      />
    </>
  );
}

export function EmbedDialog({
  open,
  onClose,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  onAdded: (item: MediaItem) => void;
}) {
  const [link, setLink] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const item = await addEmbed(link);
      onAdded(item);
      toast.success('Video link added');
      setLink('');
      onClose();
    } catch (err) {
      setError(toAppError(err, 'Could not add the video.').message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add a YouTube or Vimeo video"
      description="The video stays on YouTube/Vimeo - nothing is uploaded. Guests see a thumbnail and the video only loads when they press play."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={busy} disabled={!link.trim()}>
            Add video
          </Button>
        </>
      }
    >
      <TextField
        label="Video link"
        type="url"
        inputMode="url"
        placeholder="https://www.youtube.com/watch?v=…"
        value={link}
        error={error}
        onChange={(e) => {
          setLink(e.target.value);
          setError(undefined);
        }}
        autoFocus
      />
    </Dialog>
  );
}
