import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, ExternalLink, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { Badge } from '@/components/ui/Feedback';
import { TextAreaField, TextField } from '@/components/ui/Field';
import { useAsync } from '@/hooks/useAsync';
import {
  deleteMedia,
  MediaInUseError,
  mediaWhereUsed,
  replaceMedia,
  updateMediaDetails,
  type MediaItem,
  type UploadPhase,
} from '@/lib/api/media';
import { toAppError } from '@/lib/errors';
import { getSectionDef } from '@/features/sections/registry';
import { formatBytes, formatDateTime } from '@/lib/utils';
import { parseVideoUrl } from '@/lib/links';
import { ACCEPT_ATTR } from './constants';
import { formatDuration, itemLabel } from './filters';

const ROLE_LABEL: Record<string, string> = {
  cover: 'Cover photo',
  hero: 'Hero photo',
  gallery: 'Gallery',
  video: 'Video',
  background: 'Background',
  program: 'Program item',
  profile: 'Profile photo',
  logo: 'Logo',
  other: 'Image',
};

interface DrawerProps {
  item: MediaItem | null;
  onClose: () => void;
  onChanged: (item: MediaItem) => void;
  onDeleted: (id: string) => void;
}

/** Keyed by item so the editable fields start from the selected file. */
export function MediaDetailsDrawer(props: DrawerProps) {
  return <DetailsDrawer key={props.item?.id ?? 'none'} {...props} />;
}

function DetailsDrawer({ item, onClose, onChanged, onDeleted }: DrawerProps) {
  const [caption, setCaption] = useState(item?.caption ?? '');
  const [alt, setAlt] = useState(item?.alt_text ?? '');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<{ phase: UploadPhase; progress: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const id = item?.id ?? '';
  const usage = useAsync(() => (id ? mediaWhereUsed(id) : Promise.resolve([])), [id, item?.updated_at ?? '']);

  if (!item) return <Drawer open={false} onClose={onClose} title="" children={null} />;
  const dirty = caption !== (item.caption ?? '') || alt !== (item.alt_text ?? '');
  const active = (usage.data ?? []).filter((u) => !u.deleted);
  const embed = item.kind === 'embed' ? parseVideoUrl(item.embed_url) : null;

  const save = async () => {
    setSaving(true);
    try {
      await updateMediaDetails(item.id, {
        caption: caption.trim() || null,
        alt_text: alt.trim() || null,
      });
      onChanged({ ...item, caption: caption.trim() || null, alt_text: alt.trim() || null });
      toast.success('Details saved');
    } catch (err) {
      toast.error(toAppError(err, 'Could not save.').message);
    } finally {
      setSaving(false);
    }
  };

  const doDelete = async () => {
    setDeleting(true);
    try {
      await deleteMedia(item);
      toast.success('File deleted');
      setConfirmDelete(false);
      onDeleted(item.id);
    } catch (err) {
      setConfirmDelete(false);
      setDeleteError(
        err instanceof MediaInUseError ? err.message : toAppError(err, 'Could not delete.').message,
      );
      usage.reload();
    } finally {
      setDeleting(false);
    }
  };

  const doReplace = async (file: File) => {
    setReplacing({ phase: 'checking', progress: 0 });
    try {
      const next = await replaceMedia(item, file, {
        onPhase: (phase) => setReplacing((r) => ({ phase, progress: r?.progress ?? 0 })),
        onProgress: (progress) => setReplacing((r) => ({ phase: r?.phase ?? 'uploading', progress })),
      });
      onChanged(next);
      toast.success('File replaced. Invitations using it now show the new file.');
    } catch (err) {
      toast.error(toAppError(err, 'Could not replace the file.').message);
    } finally {
      setReplacing(null);
    }
  };

  return (
    <>
      <Drawer
        open={!!item}
        onClose={onClose}
        title={itemLabel(item)}
        footer={
          <>
            <Button
              variant="ghost"
              className="text-danger mr-auto"
              icon={<Trash2 className="size-4" />}
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </Button>
            <Button onClick={() => void save()} loading={saving} disabled={!dirty}>
              Save details
            </Button>
          </>
        }
      >
        <div className="space-y-5" data-testid="media-details">
          <div className="bg-sunken overflow-hidden rounded-xl">
            {item.kind === 'image' ? (
              <img src={item.url} alt={item.alt_text ?? ''} className="max-h-72 w-full object-contain" />
            ) : item.kind === 'video' ? (
              <video
                src={item.url}
                poster={item.variants.poster?.url}
                controls
                preload="metadata"
                playsInline
                className="max-h-72 w-full"
              />
            ) : item.previewUrl ? (
              <img src={item.previewUrl} alt="" className="max-h-72 w-full object-contain" />
            ) : (
              <p className="text-muted p-6 text-center text-sm">
                {embed?.provider === 'vimeo' ? 'Vimeo video' : 'Video link'}
              </p>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted">Type</dt>
            <dd>{item.kind === 'embed' ? `${embed?.provider ?? 'Video'} link` : item.mime_type}</dd>
            {item.width && item.height ? (
              <>
                <dt className="text-muted">Dimensions</dt>
                <dd>
                  {item.width} × {item.height}px
                </dd>
              </>
            ) : null}
            {item.size_bytes ? (
              <>
                <dt className="text-muted">Size</dt>
                <dd>{formatBytes(item.size_bytes)}</dd>
              </>
            ) : null}
            {item.duration_seconds ? (
              <>
                <dt className="text-muted">Duration</dt>
                <dd>{formatDuration(item.duration_seconds)}</dd>
              </>
            ) : null}
            <dt className="text-muted">Added</dt>
            <dd>{formatDateTime(item.created_at)}</dd>
            {item.original_name ? (
              <>
                <dt className="text-muted">Original name</dt>
                <dd className="truncate" title={item.original_name}>
                  {item.original_name}
                </dd>
              </>
            ) : null}
          </dl>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              icon={<Copy className="size-3.5" />}
              onClick={() =>
                void navigator.clipboard.writeText(item.url).then(
                  () => toast.success('Link copied'),
                  () => toast.error('Copy failed'),
                )
              }
            >
              Copy link
            </Button>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="border-line-strong hover:bg-sunken inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-sm"
            >
              <ExternalLink className="size-3.5" aria-hidden /> Open
            </a>
            {item.kind !== 'embed' ? (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RefreshCw className="size-3.5" />}
                  loading={!!replacing}
                  onClick={() => fileInput.current?.click()}
                >
                  {replacing
                    ? `${replacing.phase === 'uploading' ? `Uploading ${Math.round(replacing.progress * 100)}%` : 'Working…'}`
                    : 'Replace file'}
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  className="sr-only"
                  accept={ACCEPT_ATTR}
                  aria-label="Choose a replacement file"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void doReplace(f);
                  }}
                />
              </>
            ) : null}
          </div>

          <TextField
            label="Caption"
            maxLength={500}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />
          <TextAreaField
            label="Alt text (describes the image for screen readers)"
            rows={2}
            maxLength={300}
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            hint="Used when this file is picked for an invitation."
          />

          <section className="space-y-2">
            <h3 className="text-ink text-sm font-semibold">Where it is used</h3>
            {deleteError ? (
              <p role="alert" className="bg-danger-soft text-danger rounded-xl px-3 py-2 text-sm">
                {deleteError}
              </p>
            ) : null}
            {usage.status === 'loading' && !usage.data ? (
              <p className="text-muted text-sm">Loading…</p>
            ) : null}
            {usage.data && usage.data.length === 0 ? (
              <p className="text-muted text-sm">Not used by any invitation. It can be deleted safely.</p>
            ) : null}
            <ul className="space-y-1.5" data-testid="where-used">
              {(usage.data ?? []).map((u, i) => (
                <li
                  key={`${u.invitation_id}-${u.role}-${i}`}
                  className="flex flex-wrap items-center gap-2 text-sm"
                >
                  <Link
                    to={`/admin/invitations/${u.invitation_id}/edit?step=content`}
                    className="text-accent font-medium"
                  >
                    {u.title}
                  </Link>
                  <Badge>{ROLE_LABEL[u.role] ?? u.role}</Badge>
                  {u.section_type && u.section_type !== 'program' ? (
                    <span className="text-muted text-xs">{getSectionDef(u.section_type)?.label}</span>
                  ) : null}
                  {u.deleted ? (
                    <Badge tone="warning">In trash</Badge>
                  ) : (
                    <Badge tone="success">{u.status}</Badge>
                  )}
                </li>
              ))}
            </ul>
            {active.length ? (
              <p className="text-muted text-xs">
                Files used by active invitations cannot be deleted. Usage inside trashed invitations does not
                block deletion.
              </p>
            ) : null}
          </section>
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this file?"
        description="The file is removed from the library and storage. This cannot be undone."
        confirmLabel="Delete file"
        loading={deleting}
        onConfirm={() => void doDelete()}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  );
}
