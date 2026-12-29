import { Link } from 'react-router-dom';
import { Archive, Info, ShieldCheck, Trash2 } from 'lucide-react';
import { Card, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { useAsync } from '@/hooks/useAsync';
import { fetchRecoveryCounts } from '@/lib/api/backup';
import { formatNumber } from '@/lib/utils';
import { BackupDownloadCard } from '@/features/backup/BackupDownloadCard';
import { RestoreCard } from '@/features/backup/RestoreCard';

/**
 * Backup & recovery. The Supabase Free plan has no downloadable automatic
 * backups, so the admin downloads one here and restores it with the
 * restore_backup() RPC (one transaction).
 */
export function BackupRecoveryPage() {
  const counts = useAsync(() => fetchRecoveryCounts(), []);
  return (
    <>
      <PageHeader
        title="Backup & recovery"
        description="Download a copy of everything, restore it later, and recover archived or deleted invitations."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <BackupDownloadCard />

        <Card className="space-y-4 p-5" data-testid="recover-card">
          <div>
            <h2 className="font-medium">Recover archived &amp; trashed invitations</h2>
            <p className="text-muted mt-1 text-sm">
              Archived invitations and invitations moved to the trash are still in the database – no backup
              needed. Only <strong>permanently deleted</strong> invitations need a backup to come back.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Link
              to="/admin/invitations/archived"
              className="border-line hover:bg-sunken flex items-center gap-3 rounded-xl border p-3"
            >
              <Archive className="text-accent size-5 shrink-0" aria-hidden />
              <span className="min-w-0">
                <span className="text-ink block text-sm font-medium">Archived</span>
                <span className="text-muted block text-sm" data-testid="archived-count">
                  {counts.data ? (
                    `${formatNumber(counts.data.archived)} invitation(s)`
                  ) : (
                    <Skeleton className="w-20" />
                  )}
                </span>
              </span>
            </Link>
            <Link
              to="/admin/trash"
              className="border-line hover:bg-sunken flex items-center gap-3 rounded-xl border p-3"
            >
              <Trash2 className="text-accent size-5 shrink-0" aria-hidden />
              <span className="min-w-0">
                <span className="text-ink block text-sm font-medium">Trash</span>
                <span className="text-muted block text-sm" data-testid="trashed-count">
                  {counts.data ? (
                    `${formatNumber(counts.data.trashed)} invitation(s)`
                  ) : (
                    <Skeleton className="w-20" />
                  )}
                </span>
              </span>
            </Link>
          </div>
          {counts.error ? <p className="text-danger text-sm">{counts.error.message}</p> : null}
        </Card>

        <div className="lg:col-span-2">
          <RestoreCard />
        </div>

        <Card className="space-y-3 p-5 lg:col-span-2" data-testid="free-tier-backups">
          <h2 className="flex items-center gap-2 font-medium">
            <Info className="size-4" aria-hidden /> About Supabase free-tier backups
          </h2>
          <ul className="text-ink-soft list-disc space-y-1.5 pl-5 text-sm">
            <li>
              This site runs on the Supabase <strong>Free plan</strong>, which includes{' '}
              <strong>no automatic backups</strong> you can download or restore, and no point-in-time
              recovery. Daily backups start with the paid Pro plan – and even those never include uploaded
              photos (Storage files).
            </li>
            <li>
              So the backup you download here <strong>is</strong> the backup. Download one regularly – for
              example after adding guests, after RSVPs come in, and before big changes – and choose “Include
              media files” now and then.
            </li>
            <li>
              A free project that is not used for a week can be paused by Supabase. This site pings it twice a
              week to prevent that, but keeping your own backup is still the safe choice.
            </li>
            <li>
              Backups are intentionally <strong>not</strong> made automatically by GitHub Actions: the code
              repository is public, so database dumps must never be stored there.
            </li>
          </ul>
          <div className="bg-sunken text-ink-soft flex items-start gap-2 rounded-xl p-3 text-sm">
            <ShieldCheck className="text-accent mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              <strong>Guest privacy (RA 10173 – Data Privacy Act):</strong> a backup contains guests’ names,
              emails, phone numbers and RSVP answers. Keep it private: store it only on encrypted storage you
              control (an encrypted laptop or a private cloud folder), never share it or send it by
              chat/email, and delete old copies you no longer need – especially after the event.
            </p>
          </div>
        </Card>
      </div>
    </>
  );
}
