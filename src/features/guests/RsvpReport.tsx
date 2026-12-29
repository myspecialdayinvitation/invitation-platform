import { Link } from 'react-router-dom';
import { Badge, Card } from '@/components/ui/Feedback';
import { ATTENDANCE_SHORT } from '@/features/rsvp/model';
import { responseRate, type RsvpStats } from '@/lib/api/guests';
import { relativeTime } from '@/lib/utils';

function Stat({
  label,
  value,
  hint,
  testId,
}: {
  label: string;
  value: number | string;
  hint?: string;
  testId?: string;
}) {
  return (
    <div className="px-5 py-4">
      <p className="text-muted text-sm">{label}</p>
      <p className="text-ink mt-1 text-2xl font-medium tracking-tight" data-testid={testId}>
        {value}
      </p>
      {hint ? <p className="text-muted mt-0.5 text-xs">{hint}</p> : null}
    </div>
  );
}

const TONE = { accept: 'success', decline: 'danger', maybe: 'warning' } as const;

export function AttendanceBadge({ value }: { value: 'accept' | 'decline' | 'maybe' | 'pending' }) {
  if (value === 'pending') return <Badge>Pending</Badge>;
  return <Badge tone={TONE[value]}>{ATTENDANCE_SHORT[value]}</Badge>;
}

function Breakdown({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: { label: string; count: number }[];
  empty: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Card className="space-y-3 p-5">
      <h3 className="text-ink text-[0.9375rem] font-medium">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-muted text-sm">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.label} className="text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-ink-soft truncate">{r.label}</span>
                <span className="text-ink font-medium">{r.count}</span>
              </div>
              <div className="bg-sunken mt-1 h-1.5 overflow-hidden rounded-full">
                <div className="bg-accent h-full" style={{ width: `${(r.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** RSVP report for one invitation or all invitations (`showInvitation`). */
export function RsvpReport({
  stats,
  showInvitation = false,
}: {
  stats: RsvpStats;
  showInvitation?: boolean;
}) {
  const rate = responseRate(stats);
  return (
    <div className="space-y-5" data-testid="rsvp-report">
      <Card className="divide-line [&>*:nth-child(n+5)]:md:border-line grid grid-cols-2 divide-x divide-y overflow-hidden md:grid-cols-4 md:divide-y-0 [&>*:nth-child(n+5)]:md:border-t">
        <Stat
          label="Invited guests"
          value={stats.guests_total}
          hint={`${stats.seats_invited} seat(s)`}
          testId="stat-invited"
        />
        <Stat
          label="Coming"
          value={stats.accepted}
          hint={`${stats.attendees_expected} people expected`}
          testId="stat-accepted"
        />
        <Stat label="Not coming" value={stats.declined} testId="stat-declined" />
        <Stat
          label="Maybe"
          value={stats.maybe}
          hint={stats.attendees_maybe ? `${stats.attendees_maybe} people` : undefined}
          testId="stat-maybe"
        />
        <Stat
          label="Waiting for a reply"
          value={stats.guests_pending}
          hint="Guests on the list who have not replied"
          testId="stat-pending"
        />
        <Stat
          label="Response rate"
          value={`${rate}%`}
          hint={`${stats.guests_responded} of ${stats.guests_total} guests`}
          testId="stat-rate"
        />
        <Stat
          label="Replies"
          value={stats.responses_total}
          hint={`${stats.responses_public} via public link`}
          testId="stat-responses"
        />
        <Stat label="Checked in" value={stats.checked_in_guests} hint={`${stats.checked_in_people} people`} />
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Breakdown title="Meal preferences (people)" rows={stats.meals} empty="No meal choices yet." />
        <Breakdown title="Dietary notes" rows={stats.dietary} empty="No dietary notes yet." />
        <Card className="space-y-3 p-5">
          <h3 className="text-ink text-[0.9375rem] font-medium">Recent replies</h3>
          {stats.recent.length === 0 ? (
            <p className="text-muted text-sm">No replies yet.</p>
          ) : (
            <ul className="space-y-2" data-testid="recent-rsvps">
              {stats.recent.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="text-ink truncate font-medium">{r.respondent_name}</p>
                    <p className="text-muted truncate text-xs">
                      {showInvitation ? (
                        <Link
                          to={`/admin/guests/${r.invitation_id}?tab=responses`}
                          className="hover:underline"
                        >
                          {r.invitation_title}
                        </Link>
                      ) : null}
                      {showInvitation ? ' · ' : ''}
                      {relativeTime(r.submitted_at)}
                      {r.source === 'manual' ? ' · manual' : ''}
                    </p>
                  </div>
                  <AttendanceBadge value={r.attendance} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
