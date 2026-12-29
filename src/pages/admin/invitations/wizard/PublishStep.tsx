import { useState } from 'react';
import { AlertTriangle, Check, Copy, ExternalLink, Globe, Info, LayoutTemplate, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Badge, Card } from '@/components/ui/Feedback';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import type { CategoryWithUsage } from '@/lib/api/categories';
import { publishInvitation, unpublishInvitation } from '@/lib/api/invitations';
import { saveDraftAsTemplate } from '@/lib/api/templates';
import { toAppError } from '@/lib/errors';
import { publicInvitationUrl } from '@/lib/links';
import { requestSiteRebuild } from '@/lib/publishHook';
import { publishBlockers, type InvitationDraft, type RenderModel } from '@/features/invitations/model';
import { DeviceToggle, PreviewFrame, type Device } from './PreviewFrame';

export function PublishStep({
  draft,
  model,
  categories,
  canSave,
  flush,
  onStatusChange,
}: {
  draft: InvitationDraft;
  model: RenderModel;
  categories: CategoryWithUsage[];
  canSave: boolean;
  flush: () => Promise<boolean>;
  onStatusChange: (status: 'draft' | 'published', publishedAt: string | null) => void;
}) {
  const [device, setDevice] = useState<Device>('mobile');
  const [replayKey, setReplayKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const url = publicInvitationUrl(draft.invitation.slug);
  const status = draft.invitation.status;
  const blockers = publishBlockers(draft);
  if (!canSave) blockers.push('Fix the highlighted errors so your changes can be saved.');

  const publish = async () => {
    setBusy(true);
    try {
      if (!(await flush()))
        throw new Error('Your latest changes could not be saved. Fix the errors and try again.');
      await publishInvitation(draft.invitation.id);
      const now = new Date().toISOString();
      onStatusChange('published', now);
      const rebuild = await requestSiteRebuild(draft.invitation.slug);
      toast.success('Published! Your invitation is live.', { description: rebuild.reason });
    } catch (err) {
      toast.error(toAppError(err, 'Could not publish.').message);
    } finally {
      setBusy(false);
    }
  };

  const unpublish = async () => {
    setBusy(true);
    try {
      await unpublishInvitation(draft.invitation.id);
      onStatusChange('draft', null);
      toast.success('Unpublished. Guests can no longer open the invitation.');
    } catch (err) {
      toast.error(toAppError(err, 'Could not unpublish.').message);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Copy failed - select the link and copy it manually.');
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_22rem]">
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-medium">Preview</h3>
          <DeviceToggle value={device} onChange={setDevice} onReplay={() => setReplayKey((k) => k + 1)} />
        </div>
        <PreviewFrame key={replayKey} model={model} device={device} skipOpening={false} maxHeight={760} />
        <p className="text-muted text-center text-xs">
          This preview uses the exact same renderer as the public page.
        </p>
      </Card>

      <div className="space-y-5">
        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-medium">Publish</h3>
            {status === 'published' ? (
              <Badge tone="success">Live</Badge>
            ) : status === 'archived' ? (
              <Badge tone="warning">Archived</Badge>
            ) : (
              <Badge>Draft</Badge>
            )}
          </div>

          {blockers.length && status !== 'published' ? (
            <ul className="bg-warning-soft text-warning space-y-1 rounded-xl px-3 py-2 text-sm" role="status">
              {blockers.map((b) => (
                <li key={b} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {b}
                </li>
              ))}
            </ul>
          ) : null}

          {status === 'published' ? (
            <Button
              variant="secondary"
              className="w-full"
              icon={<Undo2 className="size-4" />}
              loading={busy}
              onClick={() => void unpublish()}
            >
              Unpublish
            </Button>
          ) : (
            <Button
              className="w-full"
              size="lg"
              icon={<Globe className="size-4" />}
              loading={busy}
              disabled={blockers.length > 0 || status === 'archived'}
              onClick={() => void publish()}
            >
              Publish invitation
            </Button>
          )}
          {status === 'archived' ? (
            <p className="text-muted text-xs">
              Restore this invitation from the Archived list before publishing.
            </p>
          ) : null}

          <div className="space-y-1.5">
            <span className="text-ink-soft text-sm font-medium">Public link</span>
            <div className="flex gap-2">
              <input
                readOnly
                value={url}
                aria-label="Public link"
                onFocus={(e) => e.currentTarget.select()}
                className="border-line-strong bg-sunken text-ink-soft h-10 min-w-0 flex-1 rounded-xl border px-3 text-sm"
              />
              <Button
                variant="secondary"
                size="icon"
                aria-label="Copy public link"
                onClick={() => void copy()}
              >
                {copied ? <Check className="text-success size-4" /> : <Copy className="size-4" />}
              </Button>
            </div>
            <a
              href={`${import.meta.env.BASE_URL}invite/${draft.invitation.slug}`}
              target="_blank"
              rel="noreferrer"
              className="text-accent hover:text-accent-hover inline-flex items-center gap-1 text-sm font-medium"
            >
              {status === 'published' ? 'Open live page' : 'Open admin preview'}{' '}
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
            {status !== 'published' ? (
              <p className="text-muted text-xs">Guests see a “not available” page until you publish.</p>
            ) : null}
          </div>
        </Card>

        <Card className="text-ink-soft space-y-2 p-5 text-sm">
          <p className="flex items-start gap-2">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <strong>Test RSVP</strong> - available in M6, together with the live RSVP form and guest codes.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <strong>QR code &amp; link previews</strong> (Messenger, Viber, WhatsApp) - available in M7.
            </span>
          </p>
        </Card>

        <Card className="space-y-2 p-5">
          <h3 className="text-ink text-sm font-semibold">Reuse this design</h3>
          <p className="text-muted text-sm">
            Save the current design and sections as a new template. The template is an independent copy.
          </p>
          <Button
            variant="secondary"
            icon={<LayoutTemplate className="size-4" />}
            onClick={() => setTplOpen(true)}
          >
            Save as template
          </Button>
        </Card>
      </div>

      <SaveAsTemplateDialog
        open={tplOpen}
        draft={draft}
        categories={categories}
        onClose={() => setTplOpen(false)}
      />
    </div>
  );
}

export function SaveAsTemplateDialog({
  open,
  draft,
  categories,
  onClose,
}: {
  open: boolean;
  draft: InvitationDraft;
  categories: CategoryWithUsage[];
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string>(draft.invitation.category_id ?? '');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters');
      return;
    }
    setBusy(true);
    try {
      const t = await saveDraftAsTemplate(draft, { name, description, categoryId: categoryId || null });
      toast.success(`Saved template “${t.name}”`);
      setName('');
      setDescription('');
      onClose();
    } catch (err) {
      setError(toAppError(err, 'Could not save the template.').message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Save as template"
      description="Copies the theme and sections (with their text). Event details, guests and RSVPs are not included."
      size="sm"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={busy}>
            Save template
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <TextField
          label="Template name"
          required
          value={name}
          error={error}
          onChange={(e) => {
            setName(e.target.value);
            setError(undefined);
          }}
          autoFocus
        />
        <TextAreaField
          label="Description"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <SelectField label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">No category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      </div>
    </Dialog>
  );
}
