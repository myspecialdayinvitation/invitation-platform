import { useState } from 'react';
import { ExternalLink, Link2, RefreshCw, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Badge, Card } from '@/components/ui/Feedback';
import { useAsync } from '@/hooks/useAsync';
import {
  SCHEDULED_REFRESH_TEXT,
  fetchLastSiteBuild,
  fetchRebuildStatus,
  hasPreviewPage,
  requestSiteRebuild,
} from '@/lib/publishHook';
import { relativeTime, formatDateTime } from '@/lib/utils';
import { QrCodePanel, SharePanel } from './SharePanel';

/** Honest status of the link preview (Open Graph page) for one invitation. */
export function LinkPreviewStatus({
  slug,
  status,
  visibility,
}: {
  slug: string;
  status: string;
  visibility: string;
}) {
  const [nonce, setNonce] = useState(0);
  const info = useAsync(async () => {
    const [rebuild, build, page] = await Promise.all([
      fetchRebuildStatus(),
      fetchLastSiteBuild(),
      status === 'published' && visibility === 'public' ? hasPreviewPage(slug) : Promise.resolve(false),
    ]);
    return { rebuild, build, page };
  }, [slug, status, visibility, nonce]);
  const [busy, setBusy] = useState(false);
  const d = info.data;
  const refresh = async () => {
    setBusy(true);
    const r = await requestSiteRebuild(slug, 'manual');
    setBusy(false);
    if (r.requested) toast.success(r.reason);
    else toast.info(r.reason);
    setNonce((n) => n + 1);
  };

  let pageLine: React.ReactNode;
  if (status !== 'published') pageLine = 'Created automatically after you publish.';
  else if (visibility === 'private')
    pageLine = 'Private invitation: apps show a generic “You’re invited” preview with no names or details.';
  else if (!d) pageLine = 'Checking…';
  else if (d.page) pageLine = <Badge tone="success">Preview page is live</Badge>;
  else pageLine = <span>Not generated yet. {SCHEDULED_REFRESH_TEXT}</span>;

  const build = d?.build;
  return (
    <Card className="space-y-3 p-5" data-testid="link-preview-status">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Link2 className="size-4" aria-hidden /> Link preview status
      </h3>
      <p className="text-muted text-sm">
        When you paste the link in Messenger, Facebook, Viber or WhatsApp they show a title, date and picture
        from a pre-built page.
      </p>
      <div className="text-ink-soft text-sm" data-testid="link-preview-page">
        {pageLine}
      </div>
      <dl className="text-ink-soft grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-muted">Last site build</dt>
        <dd>
          {build ? (
            <a href={build.html_url} target="_blank" rel="noopener noreferrer" className="hover:underline">
              <span title={formatDateTime(build.updated_at)}>{relativeTime(build.updated_at)}</span> ·{' '}
              {build.status === 'completed' ? (build.conclusion ?? 'done') : build.status}
              <ExternalLink className="ml-1 inline size-3" aria-hidden />
            </a>
          ) : d ? (
            'Unavailable right now'
          ) : (
            '…'
          )}
        </dd>
        <dt className="text-muted">Instant refresh</dt>
        <dd data-testid="instant-refresh">
          {!d ? '…' : d.rebuild === null ? 'Status unavailable' : d.rebuild.configured ? 'On' : 'Not set up'}
        </dd>
      </dl>
      {d?.rebuild?.configured ? (
        <Button
          size="sm"
          variant="secondary"
          icon={<RefreshCw className="size-4" />}
          loading={busy}
          disabled={status !== 'published'}
          onClick={() => void refresh()}
        >
          Refresh link preview now
        </Button>
      ) : d ? (
        <p className="text-muted text-xs">
          {SCHEDULED_REFRESH_TEXT} For instant refresh after publishing, add a GitHub token named{' '}
          <code>GITHUB_DISPATCH_TOKEN</code> to the Supabase Edge Function secrets (see
          docs/07-integrations.md).
        </p>
      ) : null}
    </Card>
  );
}

/** Step 6 card: QR code + button that opens the full sharing panel. */
export function ShareCard(props: {
  url: string;
  slug: string;
  title: string;
  summary?: string | undefined;
  published: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="space-y-3 p-5" data-testid="share-card">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Share2 className="size-4" aria-hidden /> Share &amp; QR code
      </h3>
      <QrCodePanel url={props.url} slug={props.slug} compact />
      <Button
        className="w-full"
        variant="secondary"
        icon={<Share2 className="size-4" />}
        onClick={() => setOpen(true)}
      >
        Share invitation…
      </Button>
      <ShareDialog open={open} onClose={() => setOpen(false)} {...props} />
    </Card>
  );
}

export function ShareDialog({
  open,
  onClose,
  title,
  guest,
  ...rest
}: {
  open: boolean;
  onClose: () => void;
  url: string;
  slug: string;
  title: string;
  summary?: string | undefined;
  published: boolean;
  guest?: { name: string; phone?: string | null; email?: string | null; seatsNote?: string } | undefined;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={guest ? `Send invitation to ${guest.name}` : 'Share invitation'}
      description={title}
      size="lg"
    >
      {open ? <SharePanel title={title} guest={guest} {...rest} /> : null}
    </Dialog>
  );
}
