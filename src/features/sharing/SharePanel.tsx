import { useEffect, useId, useMemo, useState } from 'react';
import { Check, Copy, Download, Mail, MessageCircle, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { downloadDataUrl, downloadText, qrFileName, qrPngDataUrl, qrSvg } from './qr';
import { recordShareActivity } from './shareTracking';
import {
  GUEST_TEMPLATES,
  SHARE_TARGETS,
  defaultMessage,
  guestMessage,
  shareUrl,
  type GuestTemplateKey,
  type ShareContext,
} from './share';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers without async clipboard permission
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

function CopyButton({
  text,
  label,
  testId,
  onCopied,
}: {
  text: string;
  label: string;
  testId?: string;
  onCopied?: () => void;
}) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      icon={done ? <Check className="size-4" /> : <Copy className="size-4" />}
      data-testid={testId}
      onClick={() =>
        void copyText(text).then((ok) => {
          if (!ok) return toast.error('Copy failed - select the text and copy it manually.');
          setDone(true);
          onCopied?.();
          toast.success(`${label} copied`);
          window.setTimeout(() => setDone(false), 2000);
        })
      }
    >
      {done ? 'Copied' : `Copy ${label.toLowerCase()}`}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// QR code panel
// ---------------------------------------------------------------------------
const QR_COLORS = [
  { value: '#111111', label: 'Black' },
  { value: '#1F3A5F', label: 'Navy' },
  { value: '#6B2737', label: 'Wine' },
  { value: '#2F5D3A', label: 'Forest' },
];

export function QrCodePanel({
  url,
  slug,
  suffix,
  compact = false,
}: {
  url: string;
  slug: string;
  suffix?: string;
  compact?: boolean;
}) {
  const [dark, setDark] = useState(QR_COLORS[0]!.value);
  const [preview, setPreview] = useState<string | null>(null);
  const colorId = useId();
  useEffect(() => {
    let alive = true;
    qrPngDataUrl(url, { size: 360, dark }).then(
      (d) => alive && setPreview(d),
      () => alive && setPreview(null),
    );
    return () => {
      alive = false;
    };
  }, [url, dark]);
  const name = qrFileName(slug, suffix);
  return (
    <div
      className={cn(
        'flex gap-4',
        compact ? 'flex-col items-center' : 'flex-col items-center sm:flex-row sm:items-start',
      )}
    >
      <div className="border-line rounded-xl border bg-white p-2">
        {preview ? (
          <img
            src={preview}
            alt={`QR code for ${url}`}
            width={160}
            height={160}
            className="size-40"
            data-testid="qr-preview"
          />
        ) : (
          <div className="bg-sunken size-40 animate-pulse rounded-lg" aria-hidden />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <label htmlFor={colorId} className="text-ink text-sm font-medium">
            QR colour
          </label>
          <select
            id={colorId}
            className="border-line-strong bg-surface text-ink mt-1 block h-9 rounded-lg border px-2 text-sm"
            value={dark}
            onChange={(e) => setDark(e.target.value)}
          >
            {QR_COLORS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            icon={<Download className="size-4" />}
            data-testid="qr-download-png"
            onClick={() =>
              void qrPngDataUrl(url, { size: 1024, dark }).then((d) => {
                downloadDataUrl(d, `${name}.png`);
                recordShareActivity(slug, 'qr');
              })
            }
          >
            PNG (1024 px)
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<Download className="size-4" />}
            data-testid="qr-download-svg"
            onClick={() =>
              void qrSvg(url, { dark }).then((svg) => {
                downloadText(svg, `${name}.svg`, 'image/svg+xml');
                recordShareActivity(slug, 'qr');
              })
            }
          >
            SVG (print)
          </Button>
        </div>
        <p className="text-muted text-xs">
          Generated on this device - works offline. Includes the white quiet zone scanners need; print at
          least 2.5 cm (1 inch) wide.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Share panel
// ---------------------------------------------------------------------------
export interface SharePanelProps extends ShareContext {
  /** Personal guest link: enables message templates */
  guest?: { name: string; phone?: string | null; email?: string | null; seatsNote?: string } | undefined;
  slug: string;
  /** Hide the QR block (shown elsewhere) */
  showQr?: boolean;
  /** Is the invitation published? Sharing a draft link is allowed but warned. */
  published?: boolean;
}

export function SharePanel({
  url,
  title,
  summary,
  guest,
  slug,
  showQr = true,
  published = true,
}: SharePanelProps) {
  const ctx = useMemo(() => ({ url, title, summary }), [url, title, summary]);
  const [template, setTemplate] = useState<GuestTemplateKey>('warm');
  const templateId = useId();
  const messageId = useId();
  const build = (tpl: GuestTemplateKey) =>
    guest
      ? guestMessage({ ...ctx, guestName: guest.name, seatsNote: guest.seatsNote }, tpl)
      : defaultMessage(ctx);
  const [message, setMessage] = useState(() => build(template));
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const markShared = () => recordShareActivity(slug, 'shared');
  const open = (href: string) => {
    markShared();
    if (/^https?:/i.test(href)) window.open(href, '_blank', 'noopener,noreferrer');
    else window.location.assign(href);
  };

  return (
    <div className="space-y-5" data-testid="share-panel">
      {!published ? (
        <p className="bg-warning-soft text-warning rounded-lg px-3 py-2 text-sm" role="note">
          This invitation is not published yet - guests who open the link will see “not available”.
        </p>
      ) : null}
      <div>
        <p className="text-ink text-sm font-medium">
          {guest ? `Personal link for ${guest.name}` : 'Invitation link'}
        </p>
        <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            readOnly
            value={url}
            aria-label="Invitation link"
            className="border-line-strong bg-sunken text-ink h-9 min-w-0 flex-1 rounded-lg border px-3 font-mono text-xs"
            onFocus={(e) => e.currentTarget.select()}
            data-testid="share-url"
          />
          <div className="flex gap-2">
            <CopyButton text={url} label="Link" testId="share-copy-link" onCopied={markShared} />
            {canNativeShare ? (
              <Button
                size="sm"
                icon={<Share2 className="size-4" />}
                onClick={() =>
                  void navigator
                    .share({ title, text: message.replace(url, '').trim(), url })
                    .then(markShared, () => undefined)
                }
              >
                Share…
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div>
        {guest ? (
          <div className="mb-2">
            <label htmlFor={templateId} className="text-ink text-sm font-medium">
              Message template
            </label>
            <select
              id={templateId}
              className="border-line-strong bg-surface text-ink mt-1 block h-9 rounded-lg border px-2 text-sm"
              value={template}
              onChange={(e) => {
                const tpl = e.target.value as GuestTemplateKey;
                setTemplate(tpl);
                setMessage(build(tpl));
              }}
            >
              {Object.entries(GUEST_TEMPLATES).map(([k, t]) => (
                <option key={k} value={k}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <label htmlFor={messageId} className="text-ink text-sm font-medium">
          Message
        </label>
        <textarea
          id={messageId}
          rows={guest ? 6 : 3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="border-line-strong bg-surface text-ink mt-1 block w-full rounded-lg border px-3 py-2 text-sm"
          data-testid="share-message"
        />
        <div className="mt-2">
          <CopyButton text={message} label="Message" testId="share-copy-message" onCopied={markShared} />
        </div>
      </div>

      <div>
        <p className="text-ink mb-2 text-sm font-medium">Send with</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Share to an app">
          {SHARE_TARGETS.map((t) => {
            const href = shareUrl(t.key, ctx, {
              ua,
              message,
              phone: guest?.phone ?? undefined,
              email: guest?.email ?? undefined,
            });
            return (
              <a
                key={t.key}
                href={href}
                {...(/^https?:/i.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                onClick={(e) => {
                  e.preventDefault();
                  open(href);
                }}
                className="border-line-strong bg-surface text-ink hover:bg-sunken flex h-10 items-center justify-center gap-2 rounded-lg border px-2 text-sm font-medium"
                data-testid={`share-${t.key}`}
                data-href={href}
                title={t.appOnly ? `${t.label} must be installed on this device` : undefined}
              >
                {t.key === 'email' ? (
                  <Mail className="size-4" aria-hidden />
                ) : (
                  <MessageCircle className="size-4" aria-hidden />
                )}
                {t.label}
              </a>
            );
          })}
        </div>
        <p className="text-muted mt-2 text-xs">
          Messenger opens the app on phones and the Facebook share dialog on computers. Viber needs the Viber
          app. Facebook and Messenger show the link preview (title, picture and date) from the published page.
        </p>
      </div>

      {showQr ? (
        <div>
          <p className="text-ink mb-2 text-sm font-medium">QR code</p>
          <QrCodePanel url={url} slug={slug} suffix={guest?.name} />
        </div>
      ) : null}
    </div>
  );
}
