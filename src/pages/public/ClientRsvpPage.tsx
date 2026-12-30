import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  CalendarDays,
  Check,
  Download,
  KeyRound,
  Lock,
  MapPin,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from '@/components/brand/Logo';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Card, Skeleton } from '@/components/ui/Feedback';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import {
  exportClientResponsesCsv,
  fetchClientRsvpMeta,
  recordClientManualRsvp,
  toggleClientCheckIn,
  unlockClientRsvp,
  type ClientPendingGuest,
  type ClientRsvpMeta,
  type ClientRsvpPayload,
  type ClientRsvpResponseItem,
} from '@/lib/api/clientShare';
import { cn, formatDateTime } from '@/lib/utils';

type Filter = 'all' | 'accept' | 'decline' | 'maybe' | 'pending';

function mapClientError(err: unknown): string {
  const raw =
    err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
      ? err.message
      : err instanceof Error
        ? err.message
        : String(err);
  if (raw.includes('TOO_MANY_ATTEMPTS')) {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }
  if (raw.includes('INVALID_PIN')) {
    return 'Incorrect PIN. Please check with your event organizer.';
  }
  if (raw.includes('NOT_ALLOWED')) {
    return 'This action is disabled for your link. Please contact your organizer.';
  }
  if (raw.includes('INVALID_NAME')) {
    return 'Please enter the guest’s name.';
  }
  return 'Something went wrong. Please try again.';
}

function formatEventDate(startAt: string | null, timeZone: string): string | null {
  if (!startAt) return null;
  try {
    return new Intl.DateTimeFormat('en-PH', {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: timeZone || 'Asia/Manila',
    }).format(new Date(startAt));
  } catch {
    return formatDateTime(startAt);
  }
}

const ATTENDANCE_BADGE: Record<'accept' | 'decline' | 'maybe' | 'pending', { label: string; cls: string }> = {
  accept: { label: 'Attending', cls: 'bg-success-soft text-success' },
  decline: { label: 'Declined', cls: 'bg-danger-soft text-danger' },
  maybe: { label: 'Maybe', cls: 'bg-warning-soft text-warning' },
  pending: { label: 'Pending', cls: 'bg-sunken text-muted' },
};

export function ClientRsvpPage() {
  const { token = '' } = useParams();
  const [metaState, setMetaState] = useState<'loading' | 'ready' | 'missing' | 'error'>(
    token ? 'loading' : 'missing',
  );
  const [meta, setMeta] = useState<ClientRsvpMeta | null>(null);
  const [pin, setPin] = useState('');
  const [unlockedPin, setUnlockedPin] = useState<string | null>(null);
  const [payload, setPayload] = useState<ClientRsvpPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [checkingInId, setCheckingInId] = useState<string | null>(null);

  useEffect(() => {
    document.title = meta?.title ? `${meta.title} — Client RSVP View` : 'Client RSVP View — My Special Day';
  }, [meta?.title]);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    fetchClientRsvpMeta(token)
      .then((row) => {
        if (!alive) return;
        if (!row) {
          setMetaState('missing');
          return;
        }
        setMeta(row);
        setMetaState('ready');
      })
      .catch(() => {
        if (alive) setMetaState('error');
      });
    return () => {
      alive = false;
    };
  }, [token]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pin.trim();
    if (!/^[0-9]{4,8}$/.test(cleaned)) {
      setError('Enter the 4–8 digit PIN shared by your organizer.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await unlockClientRsvp(token, cleaned);
      setPayload(data);
      setUnlockedPin(cleaned);
      setPin('');
    } catch (err) {
      setError(mapClientError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (!unlockedPin) return;
    setBusy(true);
    try {
      const data = await unlockClientRsvp(token, unlockedPin);
      setPayload(data);
      toast.success('Guest list refreshed');
    } catch (err) {
      toast.error(mapClientError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckIn = async (guestId: string, nextCheckedIn: boolean, count?: number) => {
    if (!unlockedPin) return;
    setCheckingInId(guestId);
    try {
      const data = await toggleClientCheckIn({
        token,
        pin: unlockedPin,
        guestId,
        checkedIn: nextCheckedIn,
        ...(count !== undefined ? { count } : {}),
      });
      setPayload(data);
      toast.success(nextCheckedIn ? 'Guest checked in' : 'Check-in removed');
    } catch (err) {
      toast.error(mapClientError(err));
    } finally {
      setCheckingInId(null);
    }
  };

  const handleLock = () => {
    setPayload(null);
    setUnlockedPin(null);
    setPin('');
    setError(null);
  };

  const q = search.trim().toLowerCase();

  const filteredResponses = useMemo(() => {
    if (!payload) return [];
    return payload.responses.filter((r) => {
      if (filter === 'pending') return false;
      if (filter !== 'all' && r.attendance !== filter) return false;
      if (!q) return true;
      return [r.respondent_name, r.respondent_phone, r.message, r.dietary, r.table_name, r.group_name]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [payload, filter, q]);

  const filteredPending = useMemo(() => {
    if (!payload) return [];
    if (filter !== 'all' && filter !== 'pending') return [];
    return payload.pending_guests.filter((g) => {
      if (!q) return true;
      return [g.name, g.table_name, g.group_name].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
    });
  }, [payload, filter, q]);

  return (
    <div className="bg-canvas text-ink min-h-dvh">
      <header className="border-line bg-canvas/95 sticky top-0 z-20 border-b backdrop-blur">
        <div aria-hidden className="grid h-[3px] w-full grid-cols-4">
          <span className="bg-brand-berry" />
          <span className="bg-brand-gold" />
          <span className="bg-brand-green" />
          <span className="bg-brand-blue" />
        </div>
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo size={30} />
          {payload ? (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                icon={<RefreshCw className={cn('size-4', busy && 'animate-spin')} />}
                onClick={() => void handleRefresh()}
                disabled={busy}
                aria-label="Refresh RSVP list"
              >
                <span className="hidden sm:inline">Refresh</span>
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<Lock className="size-4" />}
                onClick={handleLock}
              >
                Lock
              </Button>
            </div>
          ) : null}
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        {metaState === 'loading' ? (
          <div className="mx-auto max-w-md space-y-4">
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="h-56 w-full rounded-2xl" />
          </div>
        ) : metaState === 'missing' ? (
          <Card className="mx-auto max-w-md space-y-3 p-8 text-center" data-testid="client-link-invalid">
            <div className="bg-sunken mx-auto flex size-12 items-center justify-center rounded-2xl">
              <KeyRound className="text-muted size-6" aria-hidden />
            </div>
            <h1 className="text-xl font-medium">Link no longer active</h1>
            <p className="text-muted text-sm">
              This client RSVP link is invalid or has been turned off by your event organizer. Please ask them
              for an updated link.
            </p>
          </Card>
        ) : metaState === 'error' ? (
          <Card className="mx-auto max-w-md space-y-3 p-8 text-center">
            <h1 className="text-xl font-medium">Couldn’t load this link</h1>
            <p className="text-muted text-sm">Please check your internet connection and reload the page.</p>
          </Card>
        ) : !payload ? (
          <Card className="mx-auto max-w-md space-y-6 p-6 sm:p-8" data-testid="client-pin-form">
            <div className="space-y-2 text-center">
              <div className="bg-sunken mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl">
                <Lock className="text-accent size-5" aria-hidden />
              </div>
              <p className="text-muted text-xs font-medium tracking-wider uppercase">Private client view</p>
              <h1 className="text-2xl font-medium tracking-tight">{meta?.title}</h1>
              {meta?.start_at ? (
                <p className="text-ink-soft flex items-center justify-center gap-1.5 text-sm">
                  <CalendarDays className="text-muted size-4 shrink-0" aria-hidden />
                  {formatEventDate(meta.start_at, meta.time_zone)}
                </p>
              ) : null}
              {meta?.venue_name ? (
                <p className="text-ink-soft flex items-center justify-center gap-1.5 text-sm">
                  <MapPin className="text-muted size-4 shrink-0" aria-hidden />
                  {meta.venue_name}
                </p>
              ) : null}
            </div>

            <form onSubmit={(e) => void handleUnlock(e)} className="space-y-4">
              <TextField
                label="Enter event PIN"
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                placeholder="4–8 digit PIN"
                value={pin}
                error={error ?? undefined}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                  if (error) setError(null);
                }}
                autoFocus
              />
              <Button type="submit" className="w-full" loading={busy} data-testid="client-unlock-btn">
                Unlock RSVP list
              </Button>
            </form>
            <p className="text-muted text-center text-xs">
              Guest details are kept private and are visible only to the event organizer and host.
            </p>
          </Card>
        ) : (
          <div className="space-y-6" data-testid="client-rsvp-dashboard">
            {/* Title + Actions */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-accent text-xs font-medium tracking-wider uppercase">Live RSVP tracker</p>
                <h1 className="text-2xl font-medium tracking-tight sm:text-3xl">{payload.invitation.title}</h1>
                <div className="text-muted flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {payload.invitation.start_at ? (
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="size-4" aria-hidden />
                      {formatEventDate(payload.invitation.start_at, payload.invitation.time_zone)}
                    </span>
                  ) : null}
                  {payload.invitation.venue_name ? (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-4" aria-hidden />
                      {payload.invitation.venue_name}
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  icon={<Download className="size-4" />}
                  onClick={() => exportClientResponsesCsv(payload)}
                  data-testid="client-export-csv"
                >
                  Export Excel
                </Button>
                {payload.permissions.allow_manual_rsvp ? (
                  <Button
                    icon={<Plus className="size-4" />}
                    onClick={() => setAddOpen(true)}
                    data-testid="client-add-rsvp"
                  >
                    Add Messenger / phone RSVP
                  </Button>
                ) : null}
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile
                label="Total attending"
                value={payload.stats.attending_headcount}
                hint="headcount"
                testId="client-stat-headcount"
                accent
              />
              <StatTile
                label="Confirmed"
                value={payload.stats.confirmed_responses}
                hint={payload.stats.maybe_responses ? `+ ${payload.stats.maybe_responses} maybe` : 'replies'}
              />
              <StatTile label="Declined" value={payload.stats.declined_responses} hint="replies" />
              <StatTile
                label="Pending"
                value={payload.stats.pending_guests}
                hint={
                  payload.permissions.allow_check_in
                    ? `${payload.stats.checked_in_headcount} checked in`
                    : 'from guest list'
                }
              />
            </div>

            {/* Filter & search */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter guests">
                {(
                  [
                    ['all', `All (${payload.responses.length + payload.pending_guests.length})`],
                    ['accept', `Attending (${payload.stats.confirmed_responses})`],
                    ['decline', `Declined (${payload.stats.declined_responses})`],
                    ['maybe', `Maybe (${payload.stats.maybe_responses})`],
                    ['pending', `Pending (${payload.stats.pending_guests})`],
                  ] as [Filter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    aria-pressed={filter === key}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-xs font-medium transition',
                      filter === key
                        ? 'border-accent bg-accent text-white'
                        : 'border-line bg-surface text-ink-soft hover:bg-sunken',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, table, notes…"
                  aria-label="Search guests"
                  className="border-line-strong bg-surface text-ink h-10 w-full rounded-xl border pr-3 pl-9 text-sm"
                />
              </div>
            </div>

            {/* List */}
            {filteredResponses.length === 0 && filteredPending.length === 0 ? (
              <Card className="space-y-2 p-10 text-center">
                <Users className="text-muted mx-auto size-7" aria-hidden />
                <p className="font-medium">No matching guests yet</p>
                <p className="text-muted text-sm">
                  {payload.responses.length === 0 && payload.pending_guests.length === 0
                    ? 'As guests reply via the invitation link (or you log Messenger replies), they will appear here live.'
                    : 'Try another filter or search term.'}
                </p>
              </Card>
            ) : (
              <div className="space-y-3" data-testid="client-rsvp-list">
                {filteredResponses.map((r) => (
                  <ResponseCard
                    key={r.id}
                    item={r}
                    canCheckIn={payload.permissions.allow_check_in}
                    busy={checkingInId === r.guest_id}
                    onCheckIn={handleCheckIn}
                  />
                ))}
                {filteredPending.map((g) => (
                  <PendingCard
                    key={g.id}
                    guest={g}
                    canCheckIn={payload.permissions.allow_check_in}
                    busy={checkingInId === g.id}
                    onCheckIn={handleCheckIn}
                  />
                ))}
              </div>
            )}

            <p className="text-muted pt-4 text-center text-xs">
              Private event view powered by My Special Day · Data is visible only with this link and PIN.
            </p>
          </div>
        )}
      </main>

      {payload && unlockedPin ? (
        <AddManualRsvpDialog
          open={addOpen}
          onClose={() => setAddOpen(false)}
          token={token}
          pin={unlockedPin}
          onSaved={(updated) => {
            setPayload(updated);
            setAddOpen(false);
            toast.success('RSVP added to the live list');
          }}
        />
      ) : null}
    </div>
  );
}

function StatTile({
  label,
  value,
  hint,
  accent,
  testId,
}: {
  label: string;
  value: number;
  hint: string;
  accent?: boolean;
  testId?: string;
}) {
  return (
    <Card className={cn('p-4', accent && 'border-accent/30 bg-accent/5')}>
      <p className="text-muted text-xs font-medium">{label}</p>
      <p className="mt-1 text-3xl font-medium tracking-tight tabular-nums" data-testid={testId}>
        {value}
      </p>
      <p className="text-muted mt-0.5 text-xs">{hint}</p>
    </Card>
  );
}

function ResponseCard({
  item,
  canCheckIn,
  busy,
  onCheckIn,
}: {
  item: ClientRsvpResponseItem;
  canCheckIn: boolean;
  busy: boolean;
  onCheckIn: (guestId: string, next: boolean, count?: number) => void;
}) {
  const badge = ATTENDANCE_BADGE[item.attendance];
  const companions = Array.isArray(item.companions) ? item.companions.map(String).filter(Boolean) : [];
  const checkedIn = Boolean(item.checked_in_at);
  return (
    <Card className="space-y-2.5 p-4" data-testid="client-rsvp-row">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-medium">{item.respondent_name}</h3>
            <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', badge.cls)}>
              {badge.label}
              {item.attendance !== 'decline' ? ` · ${item.attendee_count}` : ''}
            </span>
            <span className="bg-sunken text-muted rounded-full px-2 py-0.5 text-[11px]">
              {item.source === 'manual' ? 'Messenger / manual' : 'Web RSVP'}
            </span>
          </div>
          <p className="text-muted mt-0.5 text-xs">
            {formatDateTime(item.submitted_at)}
            {item.table_name ? ` · Table ${item.table_name}` : ''}
            {item.group_name ? ` · ${item.group_name}` : ''}
            {item.respondent_phone ? ` · ${item.respondent_phone}` : ''}
          </p>
        </div>

        {canCheckIn && item.guest_id && item.attendance !== 'decline' ? (
          <Button
            size="sm"
            variant={checkedIn ? 'secondary' : 'primary'}
            loading={busy}
            icon={checkedIn ? <Check className="size-3.5" /> : <UserCheck className="size-3.5" />}
            onClick={() => onCheckIn(item.guest_id!, !checkedIn, item.attendee_count)}
          >
            {checkedIn ? 'Checked in' : 'Check in'}
          </Button>
        ) : null}
      </div>

      {(companions.length > 0 || item.meal || item.dietary || item.special_requests) ? (
        <div className="text-ink-soft flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {companions.length > 0 ? <span>With: {companions.join(', ')}</span> : null}
          {item.meal ? <span>Meal: {item.meal}</span> : null}
          {item.dietary ? <span>Dietary: {item.dietary}</span> : null}
          {item.special_requests ? <span>Note: {item.special_requests}</span> : null}
        </div>
      ) : null}

      {item.message ? (
        <p className="bg-canvas text-ink-soft flex items-start gap-2 rounded-xl px-3 py-2 text-sm">
          <MessageSquareText className="text-muted mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{item.message}</span>
        </p>
      ) : null}
    </Card>
  );
}

function PendingCard({
  guest,
  canCheckIn,
  busy,
  onCheckIn,
}: {
  guest: ClientPendingGuest;
  canCheckIn: boolean;
  busy: boolean;
  onCheckIn: (guestId: string, next: boolean, count?: number) => void;
}) {
  const checkedIn = Boolean(guest.checked_in_at);
  return (
    <Card className="flex flex-wrap items-center justify-between gap-2 p-4" data-testid="client-rsvp-row">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-medium">{guest.name}</h3>
          <span className="bg-sunken text-muted rounded-full px-2.5 py-0.5 text-xs font-medium">
            Pending · up to {guest.allowed_seats}
          </span>
        </div>
        {guest.table_name || guest.group_name ? (
          <p className="text-muted mt-0.5 text-xs">
            {[guest.table_name ? `Table ${guest.table_name}` : null, guest.group_name].filter(Boolean).join(' · ')}
          </p>
        ) : null}
      </div>
      {canCheckIn ? (
        <Button
          size="sm"
          variant={checkedIn ? 'secondary' : 'ghost'}
          loading={busy}
          icon={checkedIn ? <Check className="size-3.5" /> : <UserCheck className="size-3.5" />}
          onClick={() => onCheckIn(guest.id, !checkedIn, guest.allowed_seats)}
        >
          {checkedIn ? 'Checked in' : 'Check in'}
        </Button>
      ) : null}
    </Card>
  );
}

function AddManualRsvpDialog({
  open,
  onClose,
  token,
  pin,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
  pin: string;
  onSaved: (payload: ClientRsvpPayload) => void;
}) {
  const [name, setName] = useState('');
  const [attendance, setAttendance] = useState<'accept' | 'decline' | 'maybe'>('accept');
  const [count, setCount] = useState('1');
  const [phone, setPhone] = useState('');
  const [dietary, setDietary] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName('');
    setAttendance('accept');
    setCount('1');
    setPhone('');
    setDietary('');
    setMessage('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter the guest’s name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await recordClientManualRsvp({
        token,
        pin,
        name,
        attendance,
        attendeeCount: Math.max(1, Math.round(Number(count) || 1)),
        phone,
        dietary,
        message,
      });
      reset();
      onSaved(updated);
    } catch (err) {
      setError(mapClientError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Add Messenger / phone RSVP"
      description="Log a confirmation someone sent you directly on Messenger, Viber, or SMS."
      size="sm"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <TextField
          label="Guest name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Tita Lorna"
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField
            label="Response"
            value={attendance}
            onChange={(e) => setAttendance(e.target.value as 'accept' | 'decline' | 'maybe')}
          >
            <option value="accept">Joyfully accepts</option>
            <option value="decline">Regretfully declines</option>
            <option value="maybe">Maybe</option>
          </SelectField>
          {attendance !== 'decline' ? (
            <TextField
              label="Number of guests"
              type="number"
              min={1}
              max={50}
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
          ) : null}
        </div>
        <TextField
          label="Phone number (optional)"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="e.g. 0917 123 4567"
        />
        <TextField
          label="Dietary notes (optional)"
          value={dietary}
          onChange={(e) => setDietary(e.target.value)}
          placeholder="e.g. No pork, vegetarian"
        />
        <TextAreaField
          label="Message / note (optional)"
          rows={2}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Confirmed via Messenger"
        />
        {error ? (
          <p role="alert" className="text-danger text-sm">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} data-testid="client-manual-save">
            Save RSVP
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
