import { useEffect, useState } from 'react';
import { Copy, ExternalLink, KeyRound, RefreshCw, ShieldOff, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { Toggle } from '@/components/ui/Toggle';
import { Skeleton } from '@/components/ui/Feedback';
import {
  getClientRsvpShare,
  revokeClientRsvpShare,
  upsertClientRsvpShare,
  type ClientShareRecord,
} from '@/lib/api/clientShare';
import { toAppError } from '@/lib/errors';
import { clientRsvpUrl, localClientRsvpPath } from '@/lib/links';
import { relativeTime } from '@/lib/utils';

function randomPin(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(1000 + (buf[0]! % 9000));
}

function copyText(text: string, label: string) {
  void navigator.clipboard?.writeText(text).then(
    () => toast.success(`${label} copied`),
    () => toast.error('Copy failed — select and copy manually.'),
  );
}

export function ClientShareDialog({
  open,
  onClose,
  invitationId,
  eventTitle,
}: {
  open: boolean;
  onClose: () => void;
  invitationId: string;
  eventTitle: string;
}) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [share, setShare] = useState<ClientShareRecord | null>(null);
  const [pin, setPin] = useState('');
  const [lastPlainPin, setLastPlainPin] = useState<string | null>(null);
  const [allowManual, setAllowManual] = useState(true);
  const [allowCheckIn, setAllowCheckIn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!open || !invitationId) return;
    let alive = true;
    getClientRsvpShare(invitationId)
      .then((row) => {
        if (!alive) return;
        setShare(row);
        setPin('');
        setLastPlainPin(null);
        setError(null);
        setAllowManual(row ? row.allow_manual_rsvp : true);
        setAllowCheckIn(row ? row.allow_check_in : true);
      })
      .catch((err) => {
        if (alive) setError(toAppError(err).message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, invitationId]);

  const pinTrim = pin.trim();
  const pinValid = !pinTrim || /^[0-9]{4,8}$/.test(pinTrim);

  const handleSave = async (regenerateToken = false) => {
    setError(null);
    if (!share && !pinTrim) {
      setError('Enter a 4–8 digit PIN (or tap Generate PIN) so the guest list stays private.');
      return;
    }
    if (!pinValid) {
      setError('PIN must be 4 to 8 digits.');
      return;
    }
    setSaving(true);
    try {
      const updated = await upsertClientRsvpShare({
        invitationId,
        pin: pinTrim || null,
        allowManualRsvp: allowManual,
        allowCheckIn,
        regenerateToken,
      });
      setShare(updated);
      if (pinTrim) setLastPlainPin(pinTrim);
      setPin('');
      toast.success(
        regenerateToken
          ? 'Client link reset — old link no longer works'
          : share
            ? 'Client RSVP link updated'
            : 'Client RSVP link created',
      );
    } catch (err) {
      setError(toAppError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async () => {
    setSaving(true);
    try {
      await revokeClientRsvpShare(invitationId);
      setShare(null);
      setPin('');
      setLastPlainPin(null);
      setConfirmRevoke(false);
      toast.success('Client RSVP link revoked');
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const publicUrl = share ? clientRsvpUrl(share.token) : '';
  const previewPath = share ? `${import.meta.env.BASE_URL.replace(/\/$/, '')}${localClientRsvpPath(share.token)}` : '';

  const copyShareMessage = () => {
    if (!share) return;
    const lines = [
      `Hi! Here is your private RSVP dashboard for ${eventTitle || 'your event'}:`,
      publicUrl,
      '',
      lastPlainPin
        ? `PIN: ${lastPlainPin}`
        : 'PIN: (use the PIN I shared with you separately)',
      'You can view live RSVPs, add Messenger/phone replies, export to Excel, and check guests in on the day.',
    ];
    copyText(lines.join('\n'), 'Message for Messenger');
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title="Private client RSVP link"
        description="Give your client a PIN-protected link to view live RSVPs for this event only — no login account needed."
        size="md"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            {share ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:bg-danger-soft"
                icon={<ShieldOff className="size-4" />}
                onClick={() => setConfirmRevoke(true)}
                disabled={saving}
              >
                Revoke access
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={onClose} disabled={saving}>
                Close
              </Button>
              <Button
                onClick={() => void handleSave(false)}
                loading={saving}
                disabled={loading}
                data-testid="client-share-save"
              >
                {share ? 'Save changes' : 'Create client link'}
              </Button>
            </div>
          </div>
        }
      >
        {loading ? (
          <Skeleton className="h-48" />
        ) : (
          <div className="space-y-5" data-testid="client-share-dialog">
            <div className="bg-sunken flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm">
              <div className="flex items-center gap-2">
                <KeyRound className="text-accent size-4 shrink-0" aria-hidden />
                <span className="font-medium" data-testid="client-share-status">
                  {share ? 'Link active' : 'Not created yet'}
                </span>
              </div>
              {share?.last_accessed_at ? (
                <span className="text-muted text-xs">
                  Last opened {relativeTime(share.last_accessed_at)}
                </span>
              ) : null}
            </div>

            <div className="space-y-2">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <TextField
                    label={share ? 'New PIN (leave blank to keep current)' : 'Access PIN (4–8 digits)'}
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    placeholder={share ? '••••' : 'e.g. 4821'}
                    value={pin}
                    error={pinTrim && !pinValid ? 'Use 4 to 8 digits only.' : undefined}
                    hint="The PIN is encrypted on the server — save it before closing or copy the Messenger message below."
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  className="mb-[22px] shrink-0"
                  icon={<Sparkles className="size-4" />}
                  onClick={() => setPin(randomPin())}
                >
                  Generate
                </Button>
              </div>
            </div>

            <div className="border-line space-y-1 border-t pt-4">
              <Toggle
                label="Allow client to add Messenger / phone RSVPs"
                checked={allowManual}
                onChange={setAllowManual}
              />
              <Toggle
                label="Allow client to check guests in on event day"
                checked={allowCheckIn}
                onChange={setAllowCheckIn}
              />
            </div>

            {error ? (
              <p role="alert" className="text-danger bg-danger-soft rounded-xl px-3 py-2 text-sm">
                {error}
              </p>
            ) : null}

            {share ? (
              <div className="border-line bg-canvas space-y-3 rounded-2xl border p-4" data-testid="client-share-active">
                <label className="text-ink-soft block text-xs font-medium">Shareable link</label>
                <input
                  readOnly
                  value={publicUrl}
                  data-testid="client-share-url"
                  onFocus={(e) => e.currentTarget.select()}
                  className="border-line-strong bg-surface text-ink h-10 w-full rounded-lg border px-3 font-mono text-xs"
                />
                {lastPlainPin ? (
                  <p className="text-accent text-xs font-medium" data-testid="client-share-plain-pin">
                    PIN saved: <span className="font-mono tracking-widest">{lastPlainPin}</span> — copy the
                    Messenger message now while it is visible.
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    icon={<Copy className="size-3.5" />}
                    onClick={() => copyText(publicUrl, 'Client link')}
                  >
                    Copy link
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    icon={<Copy className="size-3.5" />}
                    onClick={copyShareMessage}
                  >
                    Copy message for Messenger
                  </Button>
                  <a
                    href={previewPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="client-share-open"
                    className="border-line-strong bg-surface hover:bg-sunken inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium"
                  >
                    <ExternalLink className="size-3.5" aria-hidden /> Open view
                  </a>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    icon={<RefreshCw className="size-3.5" />}
                    onClick={() => setConfirmReset(true)}
                    disabled={saving}
                  >
                    Reset link
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={confirmRevoke}
        onClose={() => setConfirmRevoke(false)}
        onConfirm={() => void handleRevoke()}
        title="Revoke client RSVP link?"
        description="Anyone with this link will immediately lose access to the guest list and RSVP responses."
        confirmLabel="Revoke link"
        tone="danger"
        loading={saving}
      />

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          void handleSave(true);
        }}
        title="Generate a new link?"
        description="The previous link will stop working right away. Your PIN and permission settings will stay the same unless you entered a new PIN."
        confirmLabel="Reset link"
        loading={saving}
      />
    </>
  );
}
