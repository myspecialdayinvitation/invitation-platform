import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Toggle';
import { useAsync } from '@/hooks/useAsync';
import { addEmbed, listMedia, type MediaItem } from '@/lib/api/media';
import { toAppError } from '@/lib/errors';
import { parseVideoUrl } from '@/lib/links';
import { DEFAULT_FILTERS, filterMedia, invitationOptions, type MediaFilters } from './filters';
import { MediaGrid, MediaToolbar, type ViewMode } from './MediaGrid';
import { Dropzone, UploadQueueList } from './UploadPanel';
import { useUploadQueue } from './useUploadQueue';

export type PickerAccept = 'image' | 'video';

export type PickResult = { kind: 'library'; items: MediaItem[] } | { kind: 'link'; url: string };

/**
 * Pick from the library, upload inline, or (fallback) use an external link.
 * Video pickers also accept YouTube/Vimeo links, which are saved to the
 * library so their usage is tracked.
 */
export function MediaPickerDialog({
  open,
  onClose,
  accept,
  multiple = false,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  accept: PickerAccept;
  multiple?: boolean;
  onPick: (r: PickResult) => void;
}) {
  const [tab, setTab] = useState<'library' | 'upload' | 'link'>('library');
  const result = useAsync(() => (open ? listMedia() : Promise.resolve([] as MediaItem[])), [open]);
  const [extra, setExtra] = useState<MediaItem[]>([]);
  const [filters, setFilters] = useState<MediaFilters>({ ...DEFAULT_FILTERS, type: accept });
  const [view, setView] = useState<ViewMode>('grid');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const all = useMemo(() => {
    const base = result.data ?? [];
    const ids = new Set(base.map((i) => i.id));
    return [...extra.filter((i) => !ids.has(i.id)), ...base];
  }, [result.data, extra]);
  const shown = filterMedia(all, { ...filters, type: accept });

  const select = (item: MediaItem) =>
    setSelected((s) => {
      if (!multiple) return new Set([item.id]);
      const n = new Set(s);
      if (n.has(item.id)) n.delete(item.id);
      else n.add(item.id);
      return n;
    });

  const queue = useUploadQueue((item) => {
    setExtra((x) => [item, ...x]);
    const fits = accept === 'image' ? item.kind === 'image' : item.kind === 'video';
    if (fits) setSelected((s) => (multiple ? new Set([...s, item.id]) : new Set([item.id])));
  });

  const close = () => {
    setSelected(new Set());
    setLink('');
    setLinkError(undefined);
    setTab('library');
    onClose();
  };

  const confirm = async () => {
    if (tab === 'link') {
      const url = link.trim();
      if (!/^https:\/\/\S+$/i.test(url)) return setLinkError('Enter a full link starting with https://');
      if (accept === 'video') {
        if (!parseVideoUrl(url)) {
          if (!/\.(mp4|webm|mov)(\?|$)/i.test(url))
            return setLinkError('Enter a YouTube or Vimeo link, or a direct .mp4/.webm file link.');
          onPick({ kind: 'link', url });
          return close();
        }
        setBusy(true);
        try {
          const item = await addEmbed(url);
          onPick({ kind: 'library', items: [item] });
          close();
        } catch (err) {
          setLinkError(toAppError(err).message);
        } finally {
          setBusy(false);
        }
        return;
      }
      onPick({ kind: 'link', url });
      return close();
    }
    const items = all.filter((i) => selected.has(i.id));
    // keep the order the admin selected them in the grid
    onPick({ kind: 'library', items });
    close();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={accept === 'image' ? (multiple ? 'Choose photos' : 'Choose a photo') : 'Choose a video'}
      size="lg"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button
            onClick={() => void confirm()}
            loading={busy}
            disabled={tab === 'link' ? !link.trim() : selected.size === 0 || queue.busy}
          >
            {tab === 'link'
              ? 'Use link'
              : multiple && selected.size > 1
                ? `Use ${selected.size} files`
                : 'Use selected'}
          </Button>
        </>
      }
    >
      <div className="space-y-4" data-testid="media-picker">
        <Segmented
          label="Source"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'library', label: 'Library' },
            { value: 'upload', label: 'Upload' },
            { value: 'link', label: accept === 'video' ? 'YouTube / Vimeo / link' : 'External link' },
          ]}
        />
        {tab === 'upload' ? (
          <div className="space-y-3">
            <Dropzone onFiles={queue.add} compact multiple={multiple} />
            <UploadQueueList entries={queue.entries} onRetry={queue.retry} />
            {queue.entries.some((e) => e.status === 'done') ? (
              <p className="text-muted text-sm">Uploaded files are selected automatically.</p>
            ) : null}
          </div>
        ) : null}
        {tab === 'link' ? (
          <TextField
            label={accept === 'video' ? 'Video link' : 'Image link'}
            type="url"
            inputMode="url"
            placeholder={accept === 'video' ? 'https://www.youtube.com/watch?v=…' : 'https://…/photo.jpg'}
            value={link}
            error={linkError}
            hint={
              accept === 'video'
                ? 'YouTube and Vimeo links are added to your library.'
                : 'External images are not stored in your library, cannot be cropped and may disappear if the other site removes them.'
            }
            onChange={(e) => {
              setLink(e.target.value);
              setLinkError(undefined);
            }}
          />
        ) : null}
        {tab === 'library' ? (
          <>
            <MediaToolbar
              filters={{ ...filters, type: accept }}
              onFilters={setFilters}
              view={view}
              onView={setView}
              invitations={invitationOptions(all)}
              lockType
            />
            {result.status === 'loading' && !result.data ? (
              <p className="text-muted text-sm">Loading library…</p>
            ) : shown.length === 0 ? (
              <p className="text-muted py-6 text-center text-sm">
                No {accept === 'image' ? 'photos' : 'videos'} found. Use the Upload tab to add some.
              </p>
            ) : (
              <MediaGrid items={shown} view={view} selected={selected} onToggle={select} onOpen={select} />
            )}
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
