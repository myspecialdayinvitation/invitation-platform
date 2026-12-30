import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Send,
  ShieldX,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { ActionsMenu } from '@/components/ui/Menu';
import { useAsync } from '@/hooks/useAsync';
import { requireSupabase } from '@/lib/supabase';
import {
  deleteGuests,
  deleteResponse,
  fetchRsvpStats,
  getInvitationOption,
  guestStatus,
  listGuests,
  listResponses,
  type GuestStatus,
  type GuestWithResponse,
  type ResponseRow,
} from '@/lib/api/guests';
import { toAppError } from '@/lib/errors';
import { publicInvitationUrl } from '@/lib/links';
import { cn, formatDateTime, relativeTime } from '@/lib/utils';
import { rsvpFromRow, type RsvpSettings } from '@/features/invitations/model';
import { guestLink } from '@/features/guests/codes';
import { ClientShareDialog } from '@/features/guests/ClientShareDialog';
import { CsvImportDialog } from '@/features/guests/CsvImportDialog';
import { exportGuestsCsv, exportResponsesCsv } from '@/features/guests/exports';
import { GuestFormDialog, ManualRsvpDialog } from '@/features/guests/GuestDialogs';
import { AttendanceBadge, RsvpReport } from '@/features/guests/RsvpReport';
import { ShareDialog } from '@/features/sharing/ShareWidgets';
import { downloadJson, eraseGuestPersonalData, exportGuestPersonalData } from '@/lib/api/privacy';

type Tab = 'guests' | 'responses' | 'report';

async function fetchSettings(invitationId: string): Promise<RsvpSettings> {
  const { data, error } = await requireSupabase()
    .from('rsvp_settings')
    .select('*')
    .eq('invitation_id', invitationId)
    .maybeSingle();
  if (error) throw error;
  return rsvpFromRow(data as Record<string, unknown> | null);
}

function copy(text: string, what = 'Link') {
  void navigator.clipboard.writeText(text).then(
    () => toast.success(`${what} copied`),
    () => toast.error('Copy failed - select and copy it manually.'),
  );
}

export function GuestListPage() {
  const { invitationId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (
    ['guests', 'responses', 'report'].includes(params.get('tab') ?? '') ? params.get('tab') : 'guests'
  ) as Tab;
  const invitation = useAsync(() => getInvitationOption(invitationId), [invitationId]);
  const settings = useAsync(() => fetchSettings(invitationId), [invitationId]);
  const guests = useAsync(() => listGuests(invitationId), [invitationId]);
  const [nonce, setNonce] = useState(0);
  const [clientShareOpen, setClientShareOpen] = useState(false);
  const responses = useAsync(
    () => (tab === 'responses' ? listResponses(invitationId) : Promise.resolve(null)),
    [invitationId, tab, nonce],
  );
  const stats = useAsync(
    () => (tab === 'report' ? fetchRsvpStats(invitationId) : Promise.resolve(null)),
    [invitationId, tab, nonce],
  );
  const reload = () => {
    guests.reload();
    setNonce((n) => n + 1);
  };

  const inv = invitation.data;
  const url = inv ? publicInvitationUrl(inv.slug) : '';

  if (invitation.status === 'success' && !inv) {
    return (
      <Card>
        <EmptyState
          title="Invitation not found"
          description="It may have been deleted."
          action={<Link to="/admin/guests">Back</Link>}
        />
      </Card>
    );
  }

  return (
    <>
      <PageHeader
        title={inv ? inv.title : 'Guests'}
        description={
          <>
            <Link to="/admin/guests" className="text-accent hover:underline">
              Guests
            </Link>{' '}
            · {inv?.status ?? '…'}
            {inv?.visibility === 'private' ? ' · private (guest code required)' : ''}
          </>
        }
        actions={
          inv ? (
            <>
              <Button
                variant="secondary"
                icon={<KeyRound className="size-4" />}
                onClick={() => setClientShareOpen(true)}
                data-testid="open-client-share"
              >
                Client link
              </Button>
              <Link
                to={`/admin/guests/${invitationId}/check-in`}
                className="border-line-strong bg-surface hover:bg-sunken inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm"
              >
                <UserCheck className="size-4" aria-hidden /> Check-in
              </Link>
              <Link
                to={`/admin/invitations/${invitationId}/edit?step=rsvp`}
                className="border-line-strong bg-surface hover:bg-sunken inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm"
              >
                <Pencil className="size-4" aria-hidden /> RSVP settings
              </Link>
            </>
          ) : null
        }
      />
      <nav className="border-line mb-5 flex gap-1 overflow-x-auto border-b" aria-label="Guest sections">
        {(
          [
            ['guests', 'Guest list'],
            ['responses', 'Responses'],
            ['report', 'Report'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setParams(k === 'guests' ? {} : { tab: k }, { replace: true })}
            aria-current={tab === k ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap',
              tab === k ? 'border-accent text-accent' : 'text-muted hover:text-ink border-transparent',
            )}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === 'guests' ? (
        guests.status === 'error' && !guests.data ? (
          <ErrorState message={guests.error.message} onRetry={guests.reload} />
        ) : !guests.data || !settings.data ? (
          <Skeleton className="h-64" />
        ) : (
          <GuestsTab
            invitationId={invitationId}
            title={inv?.title ?? ''}
            published={inv?.status === 'published'}
            slug={inv?.slug ?? ''}
            url={url}
            guests={guests.data}
            settings={settings.data}
            onChanged={reload}
          />
        )
      ) : null}

      {tab === 'responses' ? (
        responses.status === 'error' && !responses.data ? (
          <ErrorState message={responses.error.message} onRetry={responses.reload} />
        ) : !responses.data || !settings.data ? (
          <Skeleton className="h-64" />
        ) : (
          <ResponsesTab
            invitationId={invitationId}
            slug={inv?.slug ?? 'invitation'}
            responses={responses.data}
            guests={guests.data ?? []}
            settings={settings.data}
            onChanged={reload}
          />
        )
      ) : null}

      {tab === 'report' ? (
        stats.status === 'error' && !stats.data ? (
          <ErrorState message={stats.error.message} onRetry={stats.reload} />
        ) : stats.data ? (
          <RsvpReport stats={stats.data} />
        ) : (
          <Skeleton className="h-64" />
        )
      ) : null}

      {inv ? (
        <ClientShareDialog
          open={clientShareOpen}
          onClose={() => setClientShareOpen(false)}
          invitationId={invitationId}
          eventTitle={inv.title}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Guest list
// ---------------------------------------------------------------------------
function GuestsTab({
  invitationId,
  title,
  published,
  slug,
  url,
  guests,
  settings,
  onChanged,
}: {
  invitationId: string;
  title: string;
  published: boolean;
  slug: string;
  url: string;
  guests: GuestWithResponse[];
  settings: RsvpSettings;
  onChanged: () => void;
}) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | GuestStatus>('all');
  const [responded, setResponded] = useState<'all' | 'yes' | 'no'>('all');
  const [table, setTable] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<GuestWithResponse | null | 'new'>(null);
  const [rsvpFor, setRsvpFor] = useState<GuestWithResponse | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [confirm, setConfirm] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [shareFor, setShareFor] = useState<GuestWithResponse | null>(null);
  const [eraseFor, setEraseFor] = useState<GuestWithResponse | null>(null);

  const exportOne = async (g: GuestWithResponse) => {
    try {
      const data = await exportGuestPersonalData(g.id);
      downloadJson(data, `guest-data-${g.code}.json`);
      toast.success(`Exported ${g.name}'s data`);
    } catch (err) {
      toast.error(toAppError(err, 'Could not export.').message);
    }
  };
  const eraseOne = async () => {
    if (!eraseFor) return;
    setBusy(true);
    try {
      const r = await eraseGuestPersonalData({ guestId: eraseFor.id });
      toast.success(
        `Erased ${eraseFor.name}: guest, ${r.responses_deleted} RSVP(s) and ${r.wishes_deleted} wish(es)`,
      );
      setEraseFor(null);
      onChanged();
    } catch (err) {
      toast.error(toAppError(err, 'Could not erase.').message);
    } finally {
      setBusy(false);
    }
  };

  const tables = useMemo(
    () => [...new Set(guests.map((g) => g.table_name).filter((t): t is string => !!t))].sort(),
    [guests],
  );
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guests.filter((g) => {
      const st = guestStatus(g);
      if (status !== 'all' && st !== status) return false;
      if (responded === 'yes' && !g.response) return false;
      if (responded === 'no' && g.response) return false;
      if (table && g.table_name !== table) return false;
      if (q) {
        const hay = [g.name, g.email, g.phone, g.code, g.group_name, g.table_name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [guests, search, status, responded, table]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allShownSelected = shown.length > 0 && shown.every((g) => selected.has(g.id));

  const doDelete = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const n = await deleteGuests(confirm);
      toast.success(`Deleted ${n} guest(s)`);
      setSelected(new Set());
      setConfirm(null);
      onChanged();
    } catch (err) {
      toast.error(toAppError(err, 'Could not delete.').message);
    } finally {
      setBusy(false);
    }
  };

  const seats = guests.reduce((s, g) => s + g.allowed_seats + (g.plus_one_allowed ? 1 : 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button icon={<Plus className="size-4" />} onClick={() => setEdit('new')}>
          Add guest
        </Button>
        <Button variant="secondary" icon={<FileUp className="size-4" />} onClick={() => setImportOpen(true)}>
          Import CSV
        </Button>
        <Button
          variant="secondary"
          icon={<Download className="size-4" />}
          disabled={!guests.length}
          onClick={() => exportGuestsCsv(guests, url, slug)}
        >
          Export (Excel CSV)
        </Button>
        <span className="text-muted ml-auto text-sm" data-testid="guest-count">
          {guests.length} guest(s) · {seats} seat(s)
        </span>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">Search guests</span>
          <Search
            className="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, code, table…"
            className="border-line-strong bg-surface h-10 w-full rounded-xl border pr-3 pl-9 text-sm"
          />
        </label>
        <select
          aria-label="RSVP status"
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          className="border-line-strong bg-surface h-10 rounded-xl border px-3 text-sm"
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="accept">Attending</option>
          <option value="decline">Not attending</option>
          <option value="maybe">Maybe</option>
        </select>
        <select
          aria-label="Has responded"
          value={responded}
          onChange={(e) => setResponded(e.target.value as typeof responded)}
          className="border-line-strong bg-surface h-10 rounded-xl border px-3 text-sm"
        >
          <option value="all">Responded or not</option>
          <option value="yes">Has responded</option>
          <option value="no">Not responded</option>
        </select>
        <select
          aria-label="Table"
          value={table}
          onChange={(e) => setTable(e.target.value)}
          className="border-line-strong bg-surface h-10 rounded-xl border px-3 text-sm"
        >
          <option value="">All tables</option>
          {tables.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>

      {selected.size ? (
        <div
          className="bg-accent-soft flex flex-wrap items-center gap-3 rounded-xl px-4 py-2 text-sm"
          role="status"
        >
          <span className="text-accent-ink font-medium">{selected.size} selected</span>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
          <Button
            size="sm"
            variant="danger"
            className="ml-auto"
            icon={<Trash2 className="size-3.5" />}
            onClick={() => setConfirm([...selected])}
          >
            Delete selected
          </Button>
        </div>
      ) : null}

      {guests.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users className="size-5" />}
            title="No guests yet"
            description="Add guests one by one or import a CSV. Each guest gets a personal link with their own code and seat limit."
          />
        </Card>
      ) : (
        <div className="border-line bg-surface overflow-x-auto rounded-2xl border">
          <table className="w-full text-sm" data-testid="guest-table">
            <thead className="bg-canvas text-muted text-left text-sm">
              <tr>
                <th className="w-10 px-3 py-2">
                  <input
                    type="checkbox"
                    className="accent-accent size-4"
                    aria-label="Select all shown guests"
                    checked={allShownSelected}
                    onChange={() =>
                      setSelected(allShownSelected ? new Set() : new Set(shown.map((g) => g.id)))
                    }
                  />
                </th>
                <th className="px-3 py-2">Guest</th>
                <th className="px-3 py-2">Code</th>
                <th className="hidden px-3 py-2 md:table-cell">Seats</th>
                <th className="hidden px-3 py-2 lg:table-cell">Table</th>
                <th className="px-3 py-2">RSVP</th>
                <th className="hidden px-3 py-2 xl:table-cell">Responded</th>
                <th className="w-12 px-3 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((g) => {
                const st = guestStatus(g);
                const link = guestLink(url, g.code);
                return (
                  <tr key={g.id} className="border-line border-t" data-testid="guest-row">
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        className="accent-accent size-4"
                        aria-label={`Select ${g.name}`}
                        checked={selected.has(g.id)}
                        onChange={() => toggle(g.id)}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <p className="text-ink font-medium">{g.name}</p>
                      <p className="text-muted text-xs">
                        {[g.group_name, g.email, g.phone].filter(Boolean).join(' · ')}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1">
                        <code className="bg-sunken rounded px-1.5 py-0.5 text-xs" data-testid="guest-code">
                          {g.code}
                        </code>
                        <button
                          type="button"
                          className="text-muted hover:text-ink rounded p-1"
                          aria-label={`Copy personal link for ${g.name}`}
                          onClick={() => copy(link, 'Personal link')}
                        >
                          <Copy className="size-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="hidden px-3 py-2 md:table-cell">
                      {g.allowed_seats}
                      {g.plus_one_allowed ? ' +1' : ''}
                    </td>
                    <td className="hidden px-3 py-2 lg:table-cell">
                      {[g.table_name, g.seat_label].filter(Boolean).join(' · ') || '-'}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <AttendanceBadge value={st} />
                        {g.response && g.response.attendance !== 'decline' ? (
                          <span className="text-muted text-xs">×{g.response.attendee_count}</span>
                        ) : null}
                        {g.checked_in_at ? (
                          <ClipboardCheck className="text-success size-4" aria-label="Checked in" />
                        ) : null}
                      </div>
                    </td>
                    <td className="text-muted hidden px-3 py-2 xl:table-cell">
                      {g.response ? (
                        <span title={formatDateTime(g.response.submitted_at)}>
                          {relativeTime(g.response.submitted_at)}
                          {g.response.source === 'manual' ? ' · manual' : ''}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <ActionsMenu
                        label={`Actions for ${g.name}`}
                        items={[
                          {
                            label: 'Edit guest',
                            icon: <Pencil className="size-4" />,
                            onSelect: () => setEdit(g),
                          },
                          {
                            label: g.response ? 'Edit RSVP' : 'Record RSVP',
                            icon: <ClipboardCheck className="size-4" />,
                            onSelect: () => setRsvpFor(g),
                          },
                          {
                            label: 'Send invitation / QR',
                            icon: <Send className="size-4" />,
                            onSelect: () => setShareFor(g),
                          },
                          {
                            label: 'Copy personal link',
                            icon: <Copy className="size-4" />,
                            onSelect: () => copy(link, 'Personal link'),
                          },
                          {
                            label: 'Open personal link',
                            icon: <ExternalLink className="size-4" />,
                            onSelect: () => window.open(link, '_blank', 'noopener'),
                          },
                          {
                            label: 'Export personal data (JSON)',
                            icon: <Download className="size-4" />,
                            onSelect: () => void exportOne(g),
                          },
                          {
                            label: 'Delete guest',
                            icon: <Trash2 className="size-4" />,
                            tone: 'danger',
                            onSelect: () => setConfirm([g.id]),
                          },
                          {
                            label: 'Erase all personal data…',
                            icon: <ShieldX className="size-4" />,
                            tone: 'danger',
                            onSelect: () => setEraseFor(g),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length === 0 ? (
            <p className="text-muted p-6 text-center text-sm">No guests match these filters.</p>
          ) : null}
        </div>
      )}

      <GuestFormDialog
        open={edit !== null}
        invitationId={invitationId}
        guest={edit === 'new' ? null : edit}
        onClose={() => setEdit(null)}
        onSaved={onChanged}
      />
      <ManualRsvpDialog
        open={!!rsvpFor}
        invitationId={invitationId}
        guest={rsvpFor}
        response={rsvpFor?.response ?? null}
        attendanceOptions={settings.attendance_options}
        mealOptions={settings.meal_options}
        onClose={() => setRsvpFor(null)}
        onSaved={onChanged}
      />
      <CsvImportDialog
        open={importOpen}
        invitationId={invitationId}
        existing={guests}
        onClose={() => setImportOpen(false)}
        onImported={onChanged}
      />
      <ShareDialog
        open={!!shareFor}
        onClose={() => setShareFor(null)}
        url={shareFor ? guestLink(url, shareFor.code) : ''}
        slug={slug}
        title={title}
        published={published}
        guest={
          shareFor
            ? {
                name: shareFor.name,
                phone: shareFor.phone,
                email: shareFor.email,
                seatsNote: `Seats reserved for you: ${shareFor.allowed_seats + (shareFor.plus_one_allowed ? 1 : 0)}`,
              }
            : undefined
        }
      />
      <ConfirmDialog
        open={!!eraseFor}
        title={`Erase ${eraseFor?.name ?? 'guest'}'s personal data?`}
        description="Permanently deletes the guest, their RSVP answers and wishes, and removes their name from the activity log. Use this for a deletion request under the Data Privacy Act. Tip: export their data first if they asked for a copy. This cannot be undone."
        confirmLabel="Erase permanently"
        loading={busy}
        onConfirm={() => void eraseOne()}
        onClose={() => setEraseFor(null)}
      />
      <ConfirmDialog
        open={!!confirm}
        title={`Delete ${confirm?.length ?? 0} guest(s)?`}
        description="Their personal links stop working. RSVPs they already sent are kept (detached from the guest list)."
        confirmLabel="Delete"
        loading={busy}
        onConfirm={() => void doDelete()}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Responses (guest-linked + public link)
// ---------------------------------------------------------------------------
type ResponseWithGuest = ResponseRow & {
  guest: { name: string; code: string; table_name: string | null } | null;
  invitation: { title: string } | null;
};

function ResponsesTab({
  invitationId,
  slug,
  responses,
  guests,
  settings,
  onChanged,
}: {
  invitationId: string;
  slug: string;
  responses: ResponseWithGuest[];
  guests: GuestWithResponse[];
  settings: RsvpSettings;
  onChanged: () => void;
}) {
  const [filter, setFilter] = useState<'all' | 'accept' | 'decline' | 'maybe'>('all');
  const [editing, setEditing] = useState<ResponseWithGuest | 'new' | null>(null);
  const [del, setDel] = useState<ResponseWithGuest | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = responses.filter((r) => filter === 'all' || r.attendance === filter);
  const q = settings.custom_questions;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter responses"
          value={filter}
          onChange={(e) => setFilter(e.target.value as typeof filter)}
          className="border-line-strong bg-surface h-10 rounded-xl border px-3 text-sm"
        >
          <option value="all">All responses</option>
          <option value="accept">Attending</option>
          <option value="decline">Not attending</option>
          <option value="maybe">Maybe</option>
        </select>
        <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
          Record RSVP (not on the list)
        </Button>
        <Button
          variant="secondary"
          icon={<Download className="size-4" />}
          disabled={!responses.length}
          onClick={() => exportResponsesCsv(responses, q, `rsvp-${slug}`)}
        >
          Export (Excel CSV)
        </Button>
        <span className="text-muted ml-auto text-sm">{responses.length} response(s)</span>
      </div>
      {shown.length === 0 ? (
        <Card>
          <EmptyState title="No responses yet" description="Responses appear here as soon as guests reply." />
        </Card>
      ) : (
        <ul className="space-y-3" data-testid="response-list">
          {shown.map((r) => {
            const answers = (r.answers ?? {}) as Record<string, string>;
            return (
              <li
                key={r.id}
                className="border-line bg-surface rounded-2xl border p-4"
                data-testid="response-item"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-ink font-medium">{r.respondent_name}</p>
                    <p className="text-muted text-xs">
                      {r.guest ? `Guest list: ${r.guest.name} (${r.guest.code})` : 'Public link'} ·{' '}
                      {formatDateTime(r.submitted_at)} ·{' '}
                      {r.source === 'manual' ? 'recorded manually' : 'by guest'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <AttendanceBadge value={r.attendance} />
                    {r.attendance !== 'decline' ? <span className="text-sm">×{r.attendee_count}</span> : null}
                    <ActionsMenu
                      label={`Actions for response from ${r.respondent_name}`}
                      items={[
                        { label: 'Edit', icon: <Pencil className="size-4" />, onSelect: () => setEditing(r) },
                        {
                          label: 'Delete',
                          icon: <Trash2 className="size-4" />,
                          tone: 'danger',
                          onSelect: () => setDel(r),
                        },
                      ]}
                    />
                  </div>
                </div>
                <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                  {[
                    ['Email', r.respondent_email],
                    ['Mobile', r.respondent_phone],
                    ['Companions', Array.isArray(r.companions) ? (r.companions as string[]).join(', ') : ''],
                    ['Meal', r.meal],
                    ['Dietary', r.dietary],
                    ['Requests', r.requests],
                    ['Message', r.message],
                    ...q.map((x) => [x.label, answers[x.id] ?? ''] as [string, string]),
                  ]
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k as string} className="flex gap-2">
                        <dt className="text-muted shrink-0">{k}:</dt>
                        {/* React escapes text - guest input is never rendered as HTML */}
                        <dd className="text-ink-soft break-words whitespace-pre-line">{v}</dd>
                      </div>
                    ))}
                </dl>
              </li>
            );
          })}
        </ul>
      )}
      <ManualRsvpDialog
        open={editing !== null}
        invitationId={invitationId}
        guest={
          editing && editing !== 'new' && editing.guest_id
            ? (guests.find((g) => g.id === editing.guest_id) ?? null)
            : null
        }
        response={editing && editing !== 'new' ? editing : null}
        attendanceOptions={settings.attendance_options}
        mealOptions={settings.meal_options}
        onClose={() => setEditing(null)}
        onSaved={onChanged}
      />
      <ConfirmDialog
        open={!!del}
        title="Delete this response?"
        description="It is removed from the lists, reports and exports (kept in the activity log)."
        confirmLabel="Delete"
        loading={busy}
        onConfirm={() => {
          if (!del) return;
          setBusy(true);
          deleteResponse(del.id)
            .then(() => {
              toast.success('Response deleted');
              setDel(null);
              onChanged();
            })
            .catch((err: unknown) => toast.error(toAppError(err).message))
            .finally(() => setBusy(false));
        }}
        onClose={() => setDel(null)}
      />
    </div>
  );
}
