import { Link } from 'react-router-dom';
import { CalendarClock, ExternalLink } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { fetchUpcomingEvents } from '@/lib/api/invitations';
import { computeCountdown } from '@/lib/time';
import { pluralize } from '@/lib/utils';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { SubTabs } from '@/components/ui/SubTabs';
import { EVENT_TABS } from '@/layouts/areaTabs';
import { EventWhen } from './bits';

function daysLeft(startIso: string | null): string {
  const c = computeCountdown(startIso, null);
  if (c.phase !== 'upcoming') return 'Today';
  if (c.days === 0) return 'Today';
  return `in ${pluralize(c.days, 'day')}`;
}

export function UpcomingEventsPage() {
  const list = useAsync(() => fetchUpcomingEvents(100), []);
  return (
    <>
      <PageHeader
        title="My events"
        description="Live invitations whose event has not started yet, soonest first."
      />
      <SubTabs label="Invitation status" tabs={EVENT_TABS} className="mb-6" />
      <Card>
        {list.status === 'error' && !list.data ? (
          <ErrorState message={list.error.message} onRetry={list.reload} />
        ) : !list.data ? (
          <div className="space-y-3 p-5" aria-busy="true">
            <Skeleton className="h-4 w-60" />
            <Skeleton className="h-4 w-48" />
          </div>
        ) : list.data.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="size-5" />}
            title="No upcoming events"
            description="Publish an invitation with a future date and it will appear here."
          />
        ) : (
          <ol className="divide-line divide-y" aria-label="Upcoming events">
            {list.data.map((item) => (
              <li
                key={item.id}
                data-testid="upcoming-row"
                data-slug={item.slug}
                className="flex flex-col gap-2 px-4 py-5 sm:flex-row sm:items-center sm:px-6"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/admin/invitations/${item.id}/edit`}
                    className="text-ink hover:text-accent font-medium"
                  >
                    {item.title}
                  </Link>
                  <p className="text-ink-soft mt-0.5 text-sm">
                    <EventWhen item={item} />
                    {item.event?.venue_name ? <> · {item.event.venue_name}</> : null}
                  </p>
                </div>
                <span className="bg-success-soft text-success rounded-full px-2.5 py-1 text-xs font-medium">
                  {daysLeft(item.event?.start_at ?? null)}
                </span>
                <a
                  href={`${import.meta.env.BASE_URL}invite/${item.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:text-accent-hover inline-flex items-center gap-1 text-sm font-medium"
                >
                  Open <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}
