import { useId, useState } from 'react';
import { KeyRound, LogOut, Timer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { Card } from '@/components/ui/Feedback';
import { useAsync } from '@/hooks/useAsync';
import { getRetentionDays, purgeGuestData, setRetentionDays, type PurgeReport } from '@/lib/api/privacy';
import { toAppError } from '@/lib/errors';
import { requireSupabase } from '@/lib/supabase';

/**
 * Data retention: anonymise guest personal data of events that ended more
 * than N days ago. Always previews first; running it needs confirmation.
 */
export function RetentionCard() {
  const saved = useAsync(() => getRetentionDays(), []);
  const [days, setDays] = useState<number | null>(null);
  const [preview, setPreview] = useState<PurgeReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const inputId = useId();
  const value = days ?? saved.data ?? 90;

  const doPreview = async () => {
    setBusy(true);
    try {
      if (saved.data !== value) await setRetentionDays(value);
      setPreview(await purgeGuestData(value, true));
    } catch (err) {
      toast.error(toAppError(err, 'Could not check.').message);
    } finally {
      setBusy(false);
    }
  };
  const doPurge = async () => {
    setBusy(true);
    try {
      const r = await purgeGuestData(value, false);
      toast.success(
        `Anonymised ${r.guests} guest(s), ${r.responses} RSVP(s) and removed ${r.wishes} wish(es) from ${r.invitations.length} event(s).`,
      );
      setConfirm(false);
      setPreview(null);
    } catch (err) {
      toast.error(toAppError(err, 'Could not purge.').message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3 p-5" data-testid="retention-card">
      <h2 className="flex items-center gap-2 font-medium">
        <Timer className="size-4" aria-hidden /> Data retention
      </h2>
      <p className="text-ink-soft text-sm">
        Keep guest personal data only as long as needed. This removes names, emails, phone numbers, notes,
        RSVP answers and wishes of events that ended more than the chosen number of days ago. Attendance
        counts stay, so old reports still add up.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor={inputId} className="text-ink text-sm font-medium">
            Days after the event
          </label>
          <input
            id={inputId}
            type="number"
            min={0}
            max={3650}
            value={value}
            onChange={(e) => {
              setPreview(null);
              setDays(Math.max(0, Math.min(3650, Math.round(Number(e.target.value) || 0))));
            }}
            className="border-line-strong bg-surface text-ink mt-1 block h-10 w-28 rounded-xl border px-3 text-sm"
          />
        </div>
        <Button variant="secondary" loading={busy && !confirm} onClick={() => void doPreview()}>
          Check what would be removed
        </Button>
      </div>
      {preview ? (
        <div className="bg-sunken rounded-xl p-3 text-sm" role="status" data-testid="purge-preview">
          {preview.invitations.length === 0 ? (
            <p>Nothing to remove: no ended events older than {preview.days} days still hold guest data.</p>
          ) : (
            <>
              <p>
                <strong>{preview.invitations.length}</strong> event(s): {preview.guests} guest(s),{' '}
                {preview.responses} RSVP(s), {preview.wishes} wish(es).
              </p>
              <ul className="text-muted mt-1 list-disc pl-5 text-xs">
                {preview.invitations.slice(0, 10).map((i) => (
                  <li key={i.id}>{i.title}</li>
                ))}
                {preview.invitations.length > 10 ? (
                  <li>…and {preview.invitations.length - 10} more</li>
                ) : null}
              </ul>
              <Button className="mt-3" variant="danger" onClick={() => setConfirm(true)}>
                Remove this guest data…
              </Button>
            </>
          )}
        </div>
      ) : null}
      <p className="text-muted text-xs">Tip: download a backup first if you must keep records for a while.</p>
      <ConfirmDialog
        open={confirm}
        title="Remove guest personal data permanently?"
        description={`Guest details of ${preview?.invitations.length ?? 0} ended event(s) will be anonymised. This cannot be undone.`}
        confirmLabel="Remove permanently"
        loading={busy}
        onConfirm={() => void doPurge()}
        onClose={() => setConfirm(false)}
      />
    </Card>
  );
}

/** Session security: sign out of every device (revokes all refresh tokens). */
export function SessionCard() {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <Card className="space-y-3 p-5" data-testid="session-card">
      <h2 className="flex items-center gap-2 font-medium">
        <KeyRound className="size-4" aria-hidden /> Sessions &amp; sign-in
      </h2>
      <ul className="text-ink-soft list-disc space-y-1 pl-5 text-sm">
        <li>
          Sessions refresh automatically; an idle sign-in expires when its refresh token is revoked or unused.
        </li>
        <li>Public sign-up is disabled - only invited administrators can sign in.</li>
        <li>Lost a phone or used a shared computer? Sign out everywhere below, then change your password.</li>
      </ul>
      <Button variant="secondary" icon={<LogOut className="size-4" />} onClick={() => setConfirm(true)}>
        Sign out on all devices
      </Button>
      <ConfirmDialog
        open={confirm}
        title="Sign out on all devices?"
        tone="primary"
        description="Every browser where you are signed in (including this one) will need to sign in again."
        confirmLabel="Sign out everywhere"
        loading={busy}
        onConfirm={() => {
          setBusy(true);
          void requireSupabase()
            .auth.signOut({ scope: 'global' })
            .then(({ error }) => {
              setBusy(false);
              if (error) toast.error(error.message);
            });
        }}
        onClose={() => setConfirm(false)}
      />
    </Card>
  );
}
