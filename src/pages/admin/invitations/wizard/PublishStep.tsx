import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  FlaskConical,
  Globe,
  LayoutTemplate,
  Trash2,
  Undo2,
} from 'lucide-react';
import { Toggle } from '@/components/ui/Toggle';
import { useAsync } from '@/hooks/useAsync';
import { clearTestRsvps, countTestRsvps, createTestRsvpClient } from '@/lib/api/rsvp';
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
import { LinkPreviewStatus, ShareCard } from '@/features/sharing/ShareWidgets';
import { eventSummaryLine } from '@/features/sharing/og';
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
  const [testMode, setTestMode] = useState(false);
  const [testCode, setTestCode] = useState('');
  const [testNonce, setTestNonce] = useState(0);
  const cleanCode = testCode.trim().toUpperCase();
  const validCode = /^[A-Z0-9]{4,16}$/.test(cleanCode) ? cleanCode : null;
  const testClient = useMemo(() => {
    if (!testMode) return undefined;
    const c = createTestRsvpClient(draft.invitation.id, validCode, draft.rsvp);
    return {
      ...c,
      submit: async (...args: Parameters<typeof c.submit>) => {
        const r = await c.submit(...args);
        setTestNonce((n) => n + 1);
        return r;
      },
    };
  }, [testMode, draft.invitation.id, validCode, draft.rsvp]);
  const testCount = useAsync(() => countTestRsvps(draft.invitation.id), [draft.invitation.id, testNonce]);
  const [clearing, setClearing] = useState(false);
  const clearTests = async () => {
    setClearing(true);
    try {
      const n = await clearTestRsvps(draft.invitation.id);
      toast.success(`Removed ${n} test RSVP(s)`);
      setTestNonce((x) => x + 1);
      setReplayKey((k) => k + 1);
    } catch (err) {
      toast.error(toAppError(err, 'Could not clear test RSVPs.').message);
    } finally {
      setClearing(false);
    }
  };
  const hasRsvpSection = draft.sections.some((s) => s.type === 'rsvp' && s.is_visible);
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
      const rebuild = await requestSiteRebuild(draft.invitation.slug, 'publish');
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
      void requestSiteRebuild(draft.invitation.slug, 'unpublish');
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
        <PreviewFrame
          key={`${replayKey}-${testMode ? (validCode ?? 'test') : 'off'}`}
          model={model}
          device={device}
          skipOpening={testMode}
          maxHeight={760}
          rsvp={testClient}
        />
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
              rel="noopener noreferrer"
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

        <Card className="space-y-3 p-5" data-testid="test-rsvp-card">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <FlaskConical className="size-4" aria-hidden /> Test RSVP
          </h3>
          <p className="text-muted text-sm">
            Try the RSVP form in the preview. Test answers are saved separately, never counted in reports or
            the dashboard, and can be cleared.
          </p>
          {!draft.rsvp.enabled ? (
            <p className="text-warning text-sm">RSVPs are turned off in step 5.</p>
          ) : !hasRsvpSection ? (
            <p className="text-warning text-sm">Add a visible RSVP section in the Content step first.</p>
          ) : null}
          <Toggle label="Test mode in preview" checked={testMode} onChange={setTestMode} />
          {testMode ? (
            <TextField
              label="Guest code (optional)"
              hint="Test a personal link: enter a code from the guest list."
              value={testCode}
              maxLength={16}
              onChange={(e) => setTestCode(e.target.value)}
            />
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-ink-soft" data-testid="test-rsvp-count">
              {testCount.data ?? 0} test RSVP(s)
            </span>
            <Button
              size="sm"
              variant="secondary"
              icon={<Trash2 className="size-3.5" />}
              loading={clearing}
              disabled={!testCount.data}
              onClick={() => void clearTests()}
            >
              Clear test RSVPs
            </Button>
          </div>
          <Link
            to={`/admin/guests/${draft.invitation.id}`}
            className="text-accent hover:text-accent-hover inline-flex text-sm font-medium"
          >
            Manage guests & responses →
          </Link>
        </Card>

        <ShareCard
          url={url}
          slug={draft.invitation.slug}
          title={draft.invitation.title}
          summary={eventSummaryLine(draft.event) || undefined}
          published={status === 'published'}
        />

        <LinkPreviewStatus
          slug={draft.invitation.slug}
          status={status}
          visibility={draft.invitation.visibility}
        />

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
