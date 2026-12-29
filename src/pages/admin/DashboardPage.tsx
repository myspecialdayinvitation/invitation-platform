import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Copy, ExternalLink, Plus, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/auth/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import {
  fetchDashboardStats,
  fetchHomeEvents,
  type DashboardStats,
  type HomeEvent,
} from '@/lib/api/dashboard';
import { fetchRsvpStats, type RsvpStats } from '@/lib/api/guests';
import { publicInvitationUrl } from '@/lib/links';
import { DEFAULT_TIME_ZONE, isValidTimeZone } from '@/lib/time';
import { cn, formatNumber, pluralize } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Card, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { CardThumb } from '@/features/renderer/stationery/CardThumb';
import { ShareDialog } from '@/features/sharing/ShareWidgets';
import { eventSummaryLine } from '@/features/sharing/og';
import { getShareActivity, useShareActivityVersion } from '@/features/sharing/shareTracking';
import { greetingName, timeOfDayGreeting } from '@/features/dashboard/greeting';
import { computeNextSteps, type NextStep } from '@/features/dashboard/nextSteps';
import { StatusBadge } from './invitations/bits';

// ---------------------------------------------------------------------------
// Summary tiles
// ---------------------------------------------------------------------------
function Tile({
  value,
  label,
  detail,
  testId,
  children,
}: {
  value: number;
  label: string;
  detail: string;
  testId: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col p-6" data-testid={testId}>
      <p className="text-ink flex items-baseline gap-2">
        <span className="text-[2rem] leading-none font-medium tracking-tight" data-testid={`${testId}-value`}>
          {formatNumber(value)}
        </span>
        <span className="text-lg">{label}</span>
      </p>
      <p className="text-muted mt-2 text-sm">{detail}</p>
      {children}
    </Card>
  );
}

function SummaryTiles({ s }: { s: DashboardStats }) {
  const responded = s.guests_total - s.guests_pending;
  const rate = s.guests_total > 0 ? Math.round((responded / s.guests_total) * 100) : null;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Tile
        value={s.upcoming_events}
        label={s.upcoming_events === 1 ? 'upcoming event' : 'upcoming events'}
        detail={s.upcoming_events ? 'Celebrations still ahead' : 'No dates coming up'}
        testId="stat-upcoming"
      />
      <Tile
        value={s.guests_total}
        label={s.guests_total === 1 ? 'guest invited' : 'guests invited'}
        detail={s.guests_total ? 'Across all guest lists' : 'No guest lists yet'}
        testId="stat-guests"
      />
      <Tile
        value={s.rsvp_total}
        label={s.rsvp_total === 1 ? 'reply received' : 'replies received'}
        detail={
          rate === null
            ? s.attendees_confirmed > 0
              ? `${formatNumber(s.attendees_confirmed)} attending`
              : 'Response rate shows once you add guests'
            : s.attendees_confirmed > 0
              ? `${formatNumber(s.attendees_confirmed)} attending · ${rate}% response rate`
              : `${rate}% response rate`
        }
        testId="stat-replies"
      >
        {rate !== null ? (
          <div
            className="bg-sunken mt-4 h-1.5 overflow-hidden rounded-full"
            role="img"
            aria-label={`${rate}% of invited guests replied`}
          >
            <div className="bg-blush h-full rounded-full" style={{ width: `${rate}%` }} />
          </div>
        ) : null}
      </Tile>
    </div>
  );
}

function TilesSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-3" aria-busy="true" aria-label="Loading summary">
      {Array.from({ length: 3 }, (_, i) => (
        <Card key={i} className="p-6">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="mt-3 h-3.5 w-28" />
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Your events
// ---------------------------------------------------------------------------
function RepliesSummary({ e }: { e: HomeEvent }) {
  const r = e.replies;
  if (r.guests === 0 && r.replies === 0) {
    return (
      <div className="text-sm">
        <p className="text-muted">{e.status === 'published' ? 'No replies yet' : 'Not yet sent'}</p>
        <Link to={`/admin/guests/${e.id}`} className="text-accent hover:text-accent-hover mt-1 inline-block">
          Add guests
        </Link>
      </div>
    );
  }
  const total = r.yes + r.no + r.maybe + r.waiting || 1;
  const seg = (n: number, cls: string) =>
    n ? <span className={cn('h-full', cls)} style={{ width: `${(n / total) * 100}%` }} /> : null;
  const label = [
    `${r.yes} yes`,
    `${r.no} no`,
    ...(r.maybe ? [`${r.maybe} maybe`] : []),
    ...(r.guests ? [`${r.waiting} waiting`] : []),
  ].join(', ');
  return (
    <div className="w-full">
      <p className="text-sm" data-testid="event-replies">
        <span className="text-success">{r.yes} yes</span>
        <span className="text-muted"> · </span>
        <span className="text-danger">{r.no} no</span>
        {r.maybe ? (
          <>
            <span className="text-muted"> · </span>
            <span className="text-ink-soft">{r.maybe} maybe</span>
          </>
        ) : null}
        {r.guests ? (
          <>
            <span className="text-muted"> · </span>
            <span className="text-gold">{r.waiting} waiting</span>
          </>
        ) : null}
      </p>
      <div
        className="bg-sunken mt-2.5 flex h-1.5 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={label}
      >
        {seg(r.yes, 'bg-accent')}
        {seg(r.maybe, 'bg-brand-gold/60')}
        {seg(r.no, 'bg-blush')}
        {seg(r.waiting, 'bg-gold-soft')}
      </div>
    </div>
  );
}

/** "Sat, Oct 14, 2023 · 2:00 PM" in the event's own time zone. */
function shortWhen(startIso: string, timeZone: string): string {
  const tz = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
  const d = new Date(startIso);
  const date = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
  const time = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(
    d,
  );
  return `${date} · ${time}`;
}

function daysAwayLabel(startIso: string): string | null {
  const diffDays = Math.ceil((new Date(startIso).getTime() - Date.now()) / 86_400_000);
  if (!Number.isFinite(diffDays) || diffDays < 0) return null;
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  return `In ${diffDays} days`;
}

function EventCard({ e, onShare }: { e: HomeEvent; onShare: () => void }) {
  const ev = e.model.event;
  const when = ev.start_at ? shortWhen(ev.start_at, ev.time_zone) : null;
  const away = ev.start_at ? daysAwayLabel(ev.start_at) : null;
  const liveUrl = publicInvitationUrl(e.slug);
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(liveUrl);
      toast.success('Invitation link copied');
    } catch {
      toast.error('Could not copy link');
    }
  };
  return (
    <li>
      <Card
        className="flex flex-col overflow-hidden sm:flex-row"
        data-testid="home-event-card"
        data-slug={e.slug}
      >
        <Link
          to={`/admin/invitations/${e.id}/edit`}
          tabIndex={-1}
          aria-hidden
          className="bg-sunken flex items-center justify-center px-6 py-5 sm:w-44 sm:shrink-0 sm:py-6"
        >
          <CardThumb model={e.model} width={128} envelope />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-5 p-5 sm:p-6 md:flex-row md:items-center">
          <div className="min-w-0 flex-1">
            <h3 className="text-ink truncate text-lg font-medium">
              <Link to={`/admin/invitations/${e.id}/edit`} className="hover:text-accent">
                {e.title}
              </Link>
            </h3>
            <p className="text-ink-soft mt-1 text-sm">
              {when ?? <span className="text-muted">Date not set yet</span>}
            </p>
            {ev.venue_name ? <p className="text-ink-soft mt-0.5 truncate text-sm">{ev.venue_name}</p> : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusBadge item={{ status: e.status, deleted_at: null }} />
              {away ? (
                <span className="bg-sunken text-ink-soft inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium">
                  {away}
                </span>
              ) : null}
              {e.status === 'draft' && !ev.start_at ? (
                <span className="text-muted text-xs">Add date to publish</span>
              ) : null}
            </div>
            {e.status === 'published' ? (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium">
                <a
                  href={liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:text-accent-hover inline-flex items-center gap-1"
                  aria-label={`View live ${e.title}`}
                >
                  <ExternalLink className="size-3.5" aria-hidden />
                  View live
                </a>
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className="text-ink-soft hover:text-ink inline-flex items-center gap-1"
                  aria-label={`Copy link for ${e.title}`}
                >
                  <Copy className="size-3.5" aria-hidden />
                  Copy link
                </button>
              </div>
            ) : null}
          </div>
          <div className="border-line md:w-52 md:shrink-0 md:border-l md:pl-6">
            <RepliesSummary e={e} />
          </div>
          <div className="flex gap-2 md:w-24 md:shrink-0 md:flex-col">
            <Link
              to={`/admin/invitations/${e.id}/edit`}
              className={buttonClass('secondary', 'sm', 'flex-1 md:flex-none')}
              aria-label={`Edit ${e.title}`}
            >
              Edit
            </Link>
            <Link
              to={`/admin/guests/${e.id}`}
              className={buttonClass('secondary', 'sm', 'flex-1 md:flex-none')}
              aria-label={`Guests of ${e.title}`}
            >
              Guests
            </Link>
            <Button
              variant="secondary"
              size="sm"
              className="flex-1 md:flex-none"
              icon={<Share2 className="size-3.5" />}
              onClick={onShare}
              aria-label={`Share ${e.title}`}
            >
              Share
            </Button>
          </div>
        </div>
      </Card>
    </li>
  );
}

function EventsSkeleton() {
  return (
    <ul className="space-y-4" aria-busy="true" aria-label="Loading events">
      {Array.from({ length: 2 }, (_, i) => (
        <li key={i}>
          <Card className="flex gap-6 p-6">
            <Skeleton className="h-28 w-28" />
            <div className="flex-1 space-y-3">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3.5 w-64" />
              <Skeleton className="h-3.5 w-40" />
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Right column
// ---------------------------------------------------------------------------
function NextSteps({ steps, onShare }: { steps: NextStep[]; onShare: (eventId: string) => void }) {
  const allDone = steps.length > 0 && steps.filter((s) => !s.optional).every((s) => s.done);
  const row = (s: NextStep) => (
    <span className="flex items-start gap-3 text-left">
      <span
        aria-hidden
        className={cn(
          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border',
          s.done ? 'border-accent bg-accent text-white' : 'border-line-strong bg-surface',
        )}
      >
        {s.done ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
      </span>
      <span className="min-w-0">
        <span className={cn('block text-[0.9375rem]', s.done ? 'text-muted' : 'text-ink')}>
          <span className="sr-only">{s.done ? 'Done: ' : 'To do: '}</span>
          {s.title}
        </span>
        <span className="text-muted mt-0.5 block text-sm">{s.detail}</span>
      </span>
    </span>
  );
  return (
    <section aria-labelledby="next-steps" data-testid="next-steps">
      <h2 id="next-steps" className="text-ink text-lg font-medium">
        Next steps
      </h2>
      {allDone ? (
        <p className="text-muted mt-2 text-sm">You’re all set for this event. Replies will appear below.</p>
      ) : null}
      <ul className="mt-4 space-y-1">
        {steps.map((s) => (
          <li key={s.key} data-testid={`next-step-${s.key}`} data-done={s.done}>
            {s.action.kind === 'link' ? (
              <Link to={s.action.to} className="hover:bg-sunken -mx-2 block rounded-lg px-2 py-2.5">
                {row(s)}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => onShare((s.action as { eventId: string }).eventId)}
                className="hover:bg-sunken -mx-2 block w-[calc(100%+1rem)] rounded-lg px-2 py-2.5"
              >
                {row(s)}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const ATTENDANCE: Record<string, { label: string; cls: string }> = {
  accept: { label: 'Yes', cls: 'bg-blush-soft text-accent-ink' },
  decline: { label: 'No', cls: 'bg-sunken text-ink-soft' },
  maybe: { label: 'Maybe', cls: 'bg-gold-soft text-gold' },
};

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('') || '?'
  );
}

function RecentReplies({ stats, total }: { stats: RsvpStats | null; total: number }) {
  const recent = stats?.recent.slice(0, 5) ?? [];
  return (
    <section aria-labelledby="recent-replies" data-testid="recent-replies">
      <h2 id="recent-replies" className="text-ink text-lg font-medium">
        Recent replies
      </h2>
      {!stats ? (
        <div className="mt-4 space-y-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ) : recent.length === 0 ? (
        <p className="text-muted mt-3 text-sm">
          No replies yet. When guests answer your invitation, they show up here.
        </p>
      ) : (
        <>
          <ul className="mt-4 space-y-3">
            {recent.map((r) => {
              const a = ATTENDANCE[r.attendance] ?? ATTENDANCE.maybe!;
              return (
                <li key={r.id} className="flex items-center gap-3" data-testid="recent-reply">
                  <span
                    aria-hidden
                    className="bg-sunken text-ink-soft flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium"
                  >
                    {initials(r.respondent_name)}
                  </span>
                  <p className="min-w-0 flex-1 text-sm">
                    <span className="text-ink font-medium">{r.respondent_name}</span>
                    <span className="text-muted"> · {r.invitation_title}</span>
                  </p>
                  <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', a.cls)}>
                    {a.label}
                  </span>
                </li>
              );
            })}
          </ul>
          <Link
            to="/admin/guests"
            className="text-accent hover:text-accent-hover mt-5 inline-flex items-center gap-1.5 text-sm font-medium"
          >
            View all {pluralize(total, 'reply', 'replies')} <ArrowRight className="size-4" aria-hidden />
          </Link>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// First run
// ---------------------------------------------------------------------------
function FirstRun() {
  const steps = [
    ['Pick a design', 'Start from a template made for your occasion.'],
    ['Add the details', 'Names, date, venue and what guests should know.'],
    ['Share it', 'Send the link or a QR code, then watch the replies come in.'],
  ] as const;
  return (
    <Card className="mt-8 max-w-3xl p-8 sm:p-10" data-testid="home-empty">
      <h2 className="text-ink text-2xl font-medium tracking-tight">Create your first invitation</h2>
      <p className="text-ink-soft mt-2 max-w-xl">
        It takes a few minutes. Everything saves as you go, and nothing is visible to guests until you
        publish.
      </p>
      <ol className="mt-8 grid gap-6 sm:grid-cols-3">
        {steps.map(([title, text], i) => (
          <li key={title} className="border-line border-t pt-4">
            <p className="text-muted text-sm">Step {i + 1}</p>
            <p className="text-ink mt-1 font-medium">{title}</p>
            <p className="text-muted mt-1 text-sm">{text}</p>
          </li>
        ))}
      </ol>
      <Link to="/admin/invitations/new" className={buttonClass('primary', 'lg', 'mt-8 rounded-full')}>
        <Plus className="size-4" aria-hidden />
        Create your first invitation
      </Link>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export function DashboardPage() {
  const { profile, user } = useAuth();
  const stats = useAsync(fetchDashboardStats, []);
  const events = useAsync(() => fetchHomeEvents(4), []);
  const replies = useAsync(() => fetchRsvpStats(null), []);
  const [shareId, setShareId] = useState<string | null>(null);
  const activityVersion = useShareActivityVersion();

  const name = greetingName(profile?.display_name, profile?.email ?? user?.email);
  const greeting = `${timeOfDayGreeting()}${name ? `, ${name}` : ''}`;
  const firstRun = stats.data?.invitations_total === 0;

  const next = useMemo(
    () => computeNextSteps(events.data ?? [], getShareActivity),
    // re-derive when a share/QR action is recorded
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events.data, activityVersion],
  );
  const share = events.data?.find((e) => e.id === shareId) ?? null;

  return (
    <>
      <div className={cn('grid gap-12 lg:gap-16', !firstRun && 'lg:grid-cols-[minmax(0,1fr)_20rem]')}>
        <div className="min-w-0">
          <h1 className="text-accent text-[2rem] leading-tight font-medium tracking-[-0.02em] sm:text-[2.25rem]">
            {greeting}
          </h1>
          <p className="text-ink-soft mt-2 text-[0.9375rem]">
            Here is what’s happening with your upcoming celebrations.
          </p>

          {stats.status === 'error' && !stats.data ? (
            <Card className="mt-8">
              <ErrorState
                title="Could not load statistics"
                message={stats.error.message}
                onRetry={stats.reload}
              />
            </Card>
          ) : firstRun ? (
            <FirstRun />
          ) : (
            <>
              <section aria-label="Summary" className="mt-8">
                {stats.data ? <SummaryTiles s={stats.data} /> : <TilesSkeleton />}
              </section>

              <section aria-labelledby="your-events" className="mt-12">
                <div className="mb-4 flex items-baseline justify-between gap-4">
                  <h2 id="your-events" className="text-ink text-xl font-medium">
                    Your events
                  </h2>
                  <Link
                    to="/admin/invitations"
                    className="text-accent hover:text-accent-hover text-sm font-medium"
                  >
                    View all events
                  </Link>
                </div>
                {events.status === 'error' && !events.data ? (
                  <Card>
                    <ErrorState
                      title="Could not load your events"
                      message={events.error.message}
                      onRetry={events.reload}
                    />
                  </Card>
                ) : !events.data ? (
                  <EventsSkeleton />
                ) : events.data.length === 0 ? (
                  <Card className="p-6 text-sm">
                    <p className="text-ink">No current events.</p>
                    <p className="text-muted mt-1">
                      Your other invitations are archived.{' '}
                      <Link to="/admin/invitations/archived" className="text-accent">
                        View the archive
                      </Link>{' '}
                      or create a new invitation.
                    </p>
                  </Card>
                ) : (
                  <ul className="space-y-4" aria-label="Your events">
                    {events.data.map((e) => (
                      <EventCard key={e.id} e={e} onShare={() => setShareId(e.id)} />
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>

        {!firstRun ? (
          <aside className="space-y-10 lg:pt-2" aria-label="Next steps and recent replies">
            {next.steps.length ? (
              <>
                <NextSteps steps={next.steps} onShare={setShareId} />
                <hr className="border-line" />
              </>
            ) : null}
            <RecentReplies stats={replies.data ?? null} total={stats.data?.rsvp_total ?? 0} />
          </aside>
        ) : null}
      </div>

      <ShareDialog
        open={!!share}
        onClose={() => setShareId(null)}
        url={share ? publicInvitationUrl(share.slug) : ''}
        slug={share?.slug ?? ''}
        title={share?.title ?? ''}
        summary={share ? eventSummaryLine({ ...share.model.event, end_at: null }) || undefined : undefined}
        published={share?.status === 'published'}
      />
    </>
  );
}
