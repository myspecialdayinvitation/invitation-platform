import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Search, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { SubTabs } from '@/components/ui/SubTabs';
import { GUEST_TABS } from '@/layouts/areaTabs';
import { useAsync } from '@/hooks/useAsync';
import { fetchRsvpStats, listInvitationOptions, listResponses } from '@/lib/api/guests';
import { formatDateTime } from '@/lib/utils';
import { RsvpReport } from '@/features/guests/RsvpReport';
import { exportResponsesCsv } from '@/features/guests/exports';
import { toast } from 'sonner';
import { toAppError } from '@/lib/errors';

/** /admin/guests - overall RSVP report + pick an invitation to manage its guests. */
export function GuestsHubPage() {
  const stats = useAsync(() => fetchRsvpStats(null), []);
  const invitations = useAsync(() => listInvitationOptions(), []);
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (invitations.data ?? []).filter(
      (i) => !q || i.title.toLowerCase().includes(q) || i.slug.includes(q),
    );
  }, [invitations.data, search]);

  const exportAll = async () => {
    setExporting(true);
    try {
      exportResponsesCsv(await listResponses(null), [], 'all-rsvp-responses');
    } catch (err) {
      toast.error(toAppError(err, 'Export failed.').message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Guests"
        description="Guest lists, personal links, replies and check-in for each event. Only you can see guest details."
        actions={
          <Button
            variant="secondary"
            icon={<Download className="size-4" />}
            loading={exporting}
            onClick={() => void exportAll()}
          >
            Export all replies
          </Button>
        }
      />
      <SubTabs label="Guests" tabs={GUEST_TABS} />
      <section className="space-y-3" aria-labelledby="overall">
        <h2 id="overall" className="text-ink text-base font-semibold">
          All invitations
        </h2>
        {stats.status === 'error' && !stats.data ? (
          <ErrorState message={stats.error.message} onRetry={stats.reload} />
        ) : stats.data ? (
          <RsvpReport stats={stats.data} showInvitation />
        ) : (
          <Skeleton className="h-40" />
        )}
      </section>

      <section className="mt-8 space-y-3" aria-labelledby="pick">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pick" className="text-ink text-base font-semibold">
            Choose an invitation
          </h2>
          <label className="relative w-full sm:w-72">
            <span className="sr-only">Search invitations</span>
            <Search
              className="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invitations"
              className="border-line-strong bg-surface h-10 w-full rounded-xl border pr-3 pl-9 text-sm"
            />
          </label>
        </div>
        {invitations.status === 'error' && !invitations.data ? (
          <ErrorState message={invitations.error.message} onRetry={invitations.reload} />
        ) : !invitations.data ? (
          <Skeleton className="h-32" />
        ) : shown.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Users className="size-5" />}
              title="No invitations yet"
              description="Create an invitation first, then add its guests here."
            />
          </Card>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((i) => (
              <li key={i.id}>
                <Link
                  to={`/admin/guests/${i.id}`}
                  className="border-line bg-surface hover:shadow-card block rounded-2xl border p-4 transition-shadow"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-ink font-medium">{i.title}</span>
                    <Badge
                      tone={
                        i.status === 'published' ? 'success' : i.status === 'archived' ? 'warning' : 'neutral'
                      }
                    >
                      {i.status}
                    </Badge>
                  </div>
                  <p className="text-muted mt-1 text-sm">
                    {i.start_at ? formatDateTime(i.start_at, i.time_zone) : 'No date yet'}
                    {i.visibility === 'private' ? ' · private' : ''}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
