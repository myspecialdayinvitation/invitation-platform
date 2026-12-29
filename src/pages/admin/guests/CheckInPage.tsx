import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Minus, Plus, Search, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { useAsync } from '@/hooks/useAsync';
import {
  getInvitationOption,
  guestStatus,
  listGuests,
  setCheckIn,
  type GuestWithResponse,
} from '@/lib/api/guests';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { AttendanceBadge } from '@/features/guests/RsvpReport';
import { normalizeCode } from '@/features/guests/codes';
import { partySize } from '@/features/guests/checkin';

/** /admin/guests/:id/check-in - big touch targets, search by name or code. */
export function CheckInPage() {
  const { invitationId = '' } = useParams();
  const inv = useAsync(() => getInvitationOption(invitationId), [invitationId]);
  const result = useAsync(() => listGuests(invitationId), [invitationId]);
  const [local, setLocal] = useState<Record<string, GuestWithResponse>>({});
  const [q, setQ] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});

  const guests = useMemo(() => (result.data ?? []).map((g) => local[g.id] ?? g), [result.data, local]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const code = normalizeCode(q);
    const list = s
      ? guests.filter(
          (g) =>
            g.name.toLowerCase().includes(s) ||
            (code.length >= 3 && g.code.includes(code)) ||
            (g.table_name ?? '').toLowerCase().includes(s) ||
            (g.group_name ?? '').toLowerCase().includes(s),
        )
      : guests;
    return [...list].sort(
      (a, b) => Number(!!a.checked_in_at) - Number(!!b.checked_in_at) || a.name.localeCompare(b.name),
    );
  }, [guests, q]);

  const checkedIn = guests.filter((g) => g.checked_in_at);
  const people = checkedIn.reduce((s, g) => s + (g.checked_in_count ?? partySize(g)), 0);
  const expected = guests.filter((g) => guestStatus(g) === 'accept').reduce((s, g) => s + partySize(g), 0);

  const toggle = async (g: GuestWithResponse) => {
    setBusyId(g.id);
    try {
      const count = counts[g.id] ?? partySize(g);
      const row = await setCheckIn(g.id, !g.checked_in_at, count);
      setLocal((l) => ({ ...l, [g.id]: { ...g, ...row } }));
      toast.success(row.checked_in_at ? `${g.name} checked in (${count})` : `Check-in undone for ${g.name}`);
    } catch (err) {
      toast.error(toAppError(err, 'Could not update check-in.').message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <Link to={`/admin/guests/${invitationId}`} className="text-accent text-sm hover:underline">
            ← Guest list
          </Link>
          <h1 className="font-display text-ink text-2xl font-medium">Check-in</h1>
          <p className="text-muted text-sm">{inv.data?.title}</p>
        </div>
        <div className="text-right text-sm" role="status" aria-live="polite" data-testid="checkin-summary">
          <p className="font-display text-ink text-2xl">
            {people}
            <span className="text-muted text-base"> / {expected || '-'}</span>
          </p>
          <p className="text-muted">
            people arrived · {checkedIn.length} of {guests.length} invitations
          </p>
        </div>
      </div>

      <label className="relative block">
        <span className="sr-only">Search guest by name, code or table</span>
        <Search
          className="text-muted pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2"
          aria-hidden
        />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name, guest code or table"
          className="border-line-strong bg-surface h-14 w-full rounded-2xl border pr-4 pl-12 text-lg"
          autoFocus
        />
      </label>

      {result.status === 'error' && !result.data ? (
        <ErrorState message={result.error.message} onRetry={result.reload} />
      ) : !result.data ? (
        <Skeleton className="h-64" />
      ) : shown.length === 0 ? (
        <p className="text-muted py-10 text-center">No guest found.</p>
      ) : (
        <ul className="space-y-2" data-testid="checkin-list">
          {shown.map((g) => {
            const done = !!g.checked_in_at;
            const max = g.allowed_seats + (g.plus_one_allowed ? 1 : 0);
            const count = counts[g.id] ?? g.checked_in_count ?? partySize(g);
            return (
              <li
                key={g.id}
                className={cn(
                  'border-line bg-surface flex flex-wrap items-center gap-3 rounded-2xl border p-3',
                  done && 'bg-success-soft/50 border-success/30',
                )}
                data-testid="checkin-row"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-ink truncate text-base font-semibold">{g.name}</p>
                  <p className="text-muted text-sm">
                    <code>{g.code}</code>
                    {g.table_name ? ` · ${g.table_name}` : ''}
                    {g.seat_label ? ` · seat ${g.seat_label}` : ''}
                  </p>
                  <div className="mt-1">
                    <AttendanceBadge value={guestStatus(g)} />
                  </div>
                </div>
                {!done ? (
                  <div className="flex items-center gap-1" aria-label={`Party size for ${g.name}`}>
                    <Button
                      size="icon"
                      variant="secondary"
                      aria-label="One less"
                      disabled={count <= 1}
                      onClick={() => setCounts((c) => ({ ...c, [g.id]: Math.max(1, count - 1) }))}
                    >
                      <Minus className="size-4" />
                    </Button>
                    <span className="w-8 text-center text-lg font-semibold" data-testid="party-size">
                      {count}
                    </span>
                    <Button
                      size="icon"
                      variant="secondary"
                      aria-label="One more"
                      disabled={count >= Math.max(max, partySize(g))}
                      onClick={() => setCounts((c) => ({ ...c, [g.id]: count + 1 }))}
                    >
                      <Plus className="size-4" />
                    </Button>
                  </div>
                ) : (
                  <span className="text-success flex items-center gap-1 text-sm font-medium">
                    <CheckCircle2 className="size-5" aria-hidden /> {g.checked_in_count ?? partySize(g)}{' '}
                    arrived
                  </span>
                )}
                <Button
                  size="lg"
                  variant={done ? 'secondary' : 'primary'}
                  className="min-w-32"
                  loading={busyId === g.id}
                  icon={done ? <Undo2 className="size-4" /> : <CheckCircle2 className="size-4" />}
                  onClick={() => void toggle(g)}
                  aria-label={done ? `Undo check-in for ${g.name}` : `Check in ${g.name}`}
                >
                  {done ? 'Undo' : 'Check in'}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
