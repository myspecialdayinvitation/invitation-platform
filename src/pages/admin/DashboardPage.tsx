import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  FolderTree,
  History,
  Images,
  MailOpen,
  MessageSquareReply,
  RotateCw,
  Users,
} from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { fetchDashboardStats, fetchRecentActivity, type DashboardStats } from '@/lib/api/dashboard';
import { ActivityItem } from '@/components/ActivityItem';
import { Button } from '@/components/ui/Button';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { formatBytes, formatNumber, relativeTime } from '@/lib/utils';
import { useAuth } from '@/auth/AuthContext';

interface StatCardProps {
  label: string;
  value: number | string;
  icon: ReactNode;
  detail?: ReactNode;
}

function StatCard({ label, value, icon, detail }: StatCardProps) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-muted text-sm font-medium">{label}</p>
        <span
          className="bg-accent-soft text-accent flex size-9 items-center justify-center rounded-xl"
          aria-hidden
        >
          {icon}
        </span>
      </div>
      <p
        className="font-display text-ink mt-2 text-3xl font-medium tracking-tight"
        data-testid={`stat-${label}`}
      >
        {typeof value === 'number' ? formatNumber(value) : value}
      </p>
      {detail ? <p className="text-muted mt-1 text-xs">{detail}</p> : null}
    </Card>
  );
}

function StatsSkeleton() {
  return (
    <div
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      aria-busy="true"
      aria-label="Loading statistics"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <Card key={i} className="p-5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-4 h-8 w-16" />
          <Skeleton className="mt-3 h-3 w-32" />
        </Card>
      ))}
    </div>
  );
}

function StatsGrid({ s }: { s: DashboardStats }) {
  const rsvpRate =
    s.guests_total > 0 ? Math.round(((s.guests_total - s.guests_pending) / s.guests_total) * 100) : null;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <StatCard
        label="Invitations"
        value={s.invitations_total}
        icon={<MailOpen className="size-4.5" />}
        detail={`${formatNumber(s.invitations_published)} published · ${formatNumber(s.invitations_draft)} draft · ${formatNumber(s.invitations_archived)} archived`}
      />
      <StatCard
        label="Upcoming events"
        value={s.upcoming_events}
        icon={<CalendarClock className="size-4.5" />}
        detail="Events with a future start date"
      />
      <StatCard
        label="Guests"
        value={s.guests_total}
        icon={<Users className="size-4.5" />}
        detail={
          rsvpRate === null
            ? 'No guests added yet'
            : `${formatNumber(s.guests_pending)} awaiting reply · ${rsvpRate}% responded`
        }
      />
      <StatCard
        label="RSVPs"
        value={s.rsvp_total}
        icon={<MessageSquareReply className="size-4.5" />}
        detail={`${formatNumber(s.rsvp_accepted)} attending (${formatNumber(s.attendees_confirmed)} people) · ${formatNumber(s.rsvp_declined)} declined · ${formatNumber(s.rsvp_maybe)} maybe`}
      />
      <StatCard
        label="Media files"
        value={s.media_files}
        icon={<Images className="size-4.5" />}
        detail={`${formatBytes(s.media_bytes)} of 1 GB free-tier storage`}
      />
      <StatCard
        label="Categories & templates"
        value={`${formatNumber(s.categories_total)} / ${formatNumber(s.templates_total)}`}
        icon={<FolderTree className="size-4.5" />}
        detail="Event categories / active templates"
      />
    </div>
  );
}

function RecentActivity() {
  const activity = useAsync(() => fetchRecentActivity(8), []);
  return (
    <Card className="flex flex-col">
      <div className="border-line flex items-center justify-between border-b px-5 py-4">
        <h2 className="font-display text-base font-medium">Recent activity</h2>
        <Link to="/admin/activity" className="text-accent hover:text-accent-hover text-sm font-medium">
          View all
        </Link>
      </div>
      <div className="px-5">
        {activity.status === 'loading' && !activity.data ? (
          <ul aria-busy="true" aria-label="Loading activity">
            {Array.from({ length: 4 }, (_, i) => (
              <li key={i} className="flex gap-3 py-3">
                <Skeleton className="size-8 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </li>
            ))}
          </ul>
        ) : activity.status === 'error' ? (
          <ErrorState
            title="Could not load activity"
            message={activity.error.message}
            onRetry={activity.reload}
          />
        ) : activity.data && activity.data.length > 0 ? (
          <ul className="divide-line divide-y" data-testid="recent-activity">
            {activity.data.map((log) => (
              <ActivityItem key={log.id} log={log} />
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<History className="size-5" />}
            title="No activity yet"
            description="Changes you make — creating categories, invitations or guests — will appear here."
          />
        )}
      </div>
    </Card>
  );
}

export function DashboardPage() {
  const { profile } = useAuth();
  const stats = useAsync(fetchDashboardStats, []);
  const name = profile?.display_name || profile?.email.split('@')[0];

  return (
    <>
      <PageHeader
        title={name ? `Welcome back, ${name}` : 'Dashboard'}
        description="An overview of your invitations, guests and replies."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={stats.reload}
            loading={stats.status === 'loading' && !!stats.data}
            icon={<RotateCw className="size-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      <section aria-label="Statistics">
        {stats.status === 'error' ? (
          <Card>
            <ErrorState
              title="Could not load statistics"
              message={stats.error.message}
              onRetry={stats.reload}
            />
          </Card>
        ) : stats.data ? (
          <>
            <StatsGrid s={stats.data} />
            <p className="text-muted mt-2 text-right text-xs">
              Updated {relativeTime(stats.data.generated_at)}
            </p>
          </>
        ) : (
          <StatsSkeleton />
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <RecentActivity />
        </div>
        <Card className="lg:col-span-2">
          <div className="border-line border-b px-5 py-4">
            <h2 className="font-display text-base font-medium">Getting started</h2>
          </div>
          {stats.data && stats.data.invitations_total === 0 ? (
            <EmptyState
              icon={<MailOpen className="size-5" />}
              title="No invitations yet"
              description="Create your first invitation: pick an occasion and a template, add the event details, then publish and share the link or QR code."
              action={
                <Link
                  to="/admin/invitations/new"
                  className="bg-accent hover:bg-accent-hover inline-flex h-10 items-center rounded-xl px-4 text-sm font-medium text-white"
                >
                  Create an invitation
                </Link>
              }
            />
          ) : (
            <ul className="text-ink-soft space-y-3 px-5 py-4 text-sm">
              <li>
                <Link to="/admin/categories" className="text-accent hover:text-accent-hover font-medium">
                  Event categories
                </Link>{' '}
                — organise invitations by event type.
              </li>
              <li>
                <Link to="/admin/activity" className="text-accent hover:text-accent-hover font-medium">
                  Activity log
                </Link>{' '}
                — see every change made in the studio.
              </li>
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
