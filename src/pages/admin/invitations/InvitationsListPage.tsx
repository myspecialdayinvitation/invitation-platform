import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  MailOpen,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAsync } from '@/hooks/useAsync';
import { fetchCategories } from '@/lib/api/categories';
import {
  archiveInvitation,
  deleteInvitationPermanently,
  fetchInvitations,
  restoreFromTrash,
  trashInvitation,
  unarchiveInvitation,
  type InvitationListItem,
  type InvitationSort,
  type InvitationTab,
} from '@/lib/api/invitations';
import { CATEGORY_GROUPS } from '@/lib/catalog/categories';
import { toAppError } from '@/lib/errors';
import { cn, pluralize, relativeTime } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { ActionsMenu } from '@/components/ui/Menu';
import { SubTabs } from '@/components/ui/SubTabs';
import { EVENT_TABS } from '@/layouts/areaTabs';
import { EventWhen, StatusBadge } from './bits';
import { DuplicateDialog, TypedDeleteDialog } from './dialogs';
import { ShareDialog } from '@/features/sharing/ShareWidgets';
import { eventSummaryLine } from '@/features/sharing/og';
import { publicInvitationUrl } from '@/lib/links';
import { requestSiteRebuild } from '@/lib/publishHook';

const SORTS: { value: InvitationSort; label: string }[] = [
  { value: 'updated_desc', label: 'Recently edited' },
  { value: 'created_desc', label: 'Newest first' },
  { value: 'event_asc', label: 'Event date (soonest)' },
  { value: 'event_desc', label: 'Event date (latest)' },
  { value: 'title_asc', label: 'Title A–Z' },
];

const PAGE_SIZE = 20;

function tabFromPath(pathname: string): InvitationTab {
  if (pathname.endsWith('/trash')) return 'trash';
  if (pathname.endsWith('/drafts')) return 'drafts';
  if (pathname.endsWith('/published')) return 'published';
  if (pathname.endsWith('/archived')) return 'archived';
  return 'all';
}

type PendingAction = { kind: 'trash' | 'archive'; item: InvitationListItem } | null;

export function InvitationsListPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const tab = tabFromPath(pathname);
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const categoryId = params.get('category') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const sort = (params.get('sort') as InvitationSort | null) ?? 'updated_desc';
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);

  const [searchInput, setSearchInput] = useState(search);
  const [prevSearch, setPrevSearch] = useState(search);
  if (prevSearch !== search) {
    // URL changed elsewhere (tab switch, clear filters): sync the input.
    setPrevSearch(search);
    setSearchInput(search);
  }

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  // debounce search typing into the URL
  useEffect(() => {
    if (searchInput === search) return;
    const t = setTimeout(() => setParam('q', searchInput.trim()), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const list = useAsync(
    () => fetchInvitations({ tab, search, categoryId, from, to, sort, page, pageSize: PAGE_SIZE }),
    [tab, search, categoryId, from, to, sort, page],
  );
  const categories = useAsync(fetchCategories, []);

  const [dup, setDup] = useState<InvitationListItem | null>(null);
  const [share, setShare] = useState<InvitationListItem | null>(null);
  const [pending, setPending] = useState<PendingAction>(null);
  const [toDelete, setToDelete] = useState<InvitationListItem | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>, success: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(success);
      list.reload();
      return true;
    } catch (err) {
      toast.error(toAppError(err).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const filtersActive = !!(search || categoryId || from || to);
  const filterCount = [categoryId, from, to].filter(Boolean).length + (sort !== 'updated_desc' ? 1 : 0);
  // Phones: category, sort and dates fold away behind "Filters" (open when any is set).
  const [showFilters, setShowFilters] = useState(filterCount > 0);
  const rows = list.data?.rows ?? [];
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const groupedCategories = useMemo(
    () =>
      CATEGORY_GROUPS.map((g) => ({
        ...g,
        items: (categories.data ?? []).filter((c) => c.group_key === g.key),
      })).filter((g) => g.items.length),
    [categories.data],
  );

  const title = tab === 'trash' ? 'Trash' : 'My events';

  return (
    <>
      <PageHeader
        title={title}
        description={
          tab === 'trash'
            ? 'Invitations moved to the trash. Restore them or delete them permanently.'
            : 'All your invitations: drafts, live and archived.'
        }
        actions={
          <Button
            icon={<Plus className="size-4" />}
            className="max-lg:hidden"
            onClick={() => navigate('/admin/invitations/new')}
          >
            New invitation
          </Button>
        }
      />

      <SubTabs label="Invitation status" tabs={EVENT_TABS} className="mb-6" />

      <Card>
        <div className="border-line grid gap-3 border-b px-4 py-4 sm:px-6 md:grid-cols-[1fr_auto_auto]">
          <div className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Search invitations</span>
              <Search
                className="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                aria-hidden
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by title or link"
                className="border-line-strong bg-surface focus:border-accent focus:ring-accent/12 h-11 w-full rounded-lg border pr-3 pl-9 text-sm focus:ring-3 focus:outline-none"
              />
            </label>
            <Button
              variant="secondary"
              className="md:hidden"
              icon={<SlidersHorizontal className="size-4" />}
              aria-expanded={showFilters}
              onClick={() => setShowFilters((v) => !v)}
            >
              Filters{filterCount ? ` (${filterCount})` : ''}
            </Button>
          </div>
          <select
            value={categoryId}
            onChange={(e) => setParam('category', e.target.value)}
            className={cn(
              'border-line-strong bg-surface h-11 rounded-lg border px-3 text-sm',
              !showFilters && 'max-md:hidden',
            )}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {groupedCategories.map((g) => (
              <optgroup key={g.key} label={g.label}>
                {g.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <select
            value={sort}
            onChange={(e) => setParam('sort', e.target.value)}
            className={cn(
              'border-line-strong bg-surface h-11 rounded-lg border px-3 text-sm',
              !showFilters && 'max-md:hidden',
            )}
            aria-label="Sort invitations"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <div
            className={cn(
              'flex flex-wrap items-center gap-2 text-sm md:col-span-3',
              !showFilters && 'max-md:hidden',
            )}
          >
            <span className="text-muted">Event date</span>
            <input
              type="date"
              aria-label="Event date from"
              value={from}
              onChange={(e) => setParam('from', e.target.value)}
              className="border-line-strong bg-surface h-10 rounded-lg border px-2 text-sm"
            />
            <span className="text-muted">to</span>
            <input
              type="date"
              aria-label="Event date to"
              value={to}
              onChange={(e) => setParam('to', e.target.value)}
              className="border-line-strong bg-surface h-10 rounded-lg border px-2 text-sm"
            />
            {filtersActive ? (
              <Button
                variant="ghost"
                size="sm"
                icon={<X className="size-3.5" />}
                onClick={() => {
                  setSearchInput('');
                  setParams(new URLSearchParams(sort !== 'updated_desc' ? { sort } : {}), { replace: true });
                }}
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        </div>

        {list.status === 'error' && !list.data ? (
          <ErrorState title="Could not load invitations" message={list.error.message} onRetry={list.reload} />
        ) : !list.data ? (
          <ul aria-busy="true" aria-label="Loading invitations" className="divide-line divide-y">
            {Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="space-y-2 px-5 py-4">
                <Skeleton className="h-4 w-52" />
                <Skeleton className="h-3 w-72" />
              </li>
            ))}
          </ul>
        ) : rows.length === 0 ? (
          filtersActive ? (
            <EmptyState
              icon={<Search className="size-5" />}
              title="No matching invitations"
              description="Try a different search, category or date range."
            />
          ) : (
            <EmptyState
              icon={tab === 'trash' ? <Trash2 className="size-5" /> : <MailOpen className="size-5" />}
              title={tab === 'trash' ? 'The trash is empty' : 'No invitations here yet'}
              description={
                tab === 'trash'
                  ? 'Invitations you move to the trash appear here.'
                  : 'Start from one of the 14 templates or a blank design.'
              }
              action={
                tab === 'trash' ? undefined : (
                  <Button
                    icon={<Plus className="size-4" />}
                    onClick={() => navigate('/admin/invitations/new')}
                  >
                    New invitation
                  </Button>
                )
              }
            />
          )
        ) : (
          <ul
            className={cn(
              'divide-line divide-y',
              list.status === 'loading' && 'opacity-60 transition-opacity',
            )}
            aria-label="Invitations"
          >
            {rows.map((item) => (
              <li
                key={item.id}
                data-testid="invitation-row"
                data-slug={item.slug}
                className="flex flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:px-6"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.deleted_at ? (
                      <span className="text-ink font-medium">{item.title}</span>
                    ) : (
                      <Link
                        to={`/admin/invitations/${item.id}/edit`}
                        className="text-ink hover:text-accent font-medium"
                      >
                        {item.title}
                      </Link>
                    )}
                    <StatusBadge item={item} />
                    {item.visibility === 'private' ? <Badge tone="gold">Private</Badge> : null}
                  </div>
                  <p className="text-muted mt-0.5 truncate text-sm">
                    <span className="font-mono text-xs">/invite/{item.slug}</span>
                    {item.category ? <> · {item.category.name}</> : null}
                  </p>
                  <p className="text-ink-soft mt-1 text-xs">
                    <EventWhen item={item} /> · edited {relativeTime(item.updated_at)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {item.deleted_at ? (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<RotateCcw className="size-3.5" />}
                        disabled={busy}
                        onClick={() => void run(() => restoreFromTrash(item.id), `Restored “${item.title}”`)}
                        aria-label={`Restore ${item.title}`}
                      >
                        Restore
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="hover:text-danger"
                        icon={<Trash2 className="size-3.5" />}
                        onClick={() => setToDelete(item)}
                        aria-label={`Delete ${item.title} permanently`}
                      >
                        Delete forever
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Pencil className="size-3.5" />}
                        onClick={() => navigate(`/admin/invitations/${item.id}/edit`)}
                        aria-label={`Edit ${item.title}`}
                      >
                        Edit
                      </Button>
                      <ActionsMenu
                        label={`More actions for ${item.title}`}
                        items={[
                          {
                            label: item.status === 'published' ? 'View live page' : 'Preview',
                            icon: <ExternalLink className="size-4" />,
                            onSelect: () =>
                              window.open(
                                `${import.meta.env.BASE_URL}invite/${item.slug}`,
                                '_blank',
                                'noopener',
                              ),
                          },
                          {
                            label: 'Share & QR code',
                            icon: <Share2 className="size-4" />,
                            onSelect: () => setShare(item),
                          },
                          {
                            label: 'Duplicate',
                            icon: <Copy className="size-4" />,
                            onSelect: () => setDup(item),
                          },
                          {
                            label: 'Archive',
                            icon: <Archive className="size-4" />,
                            hidden: item.status === 'archived',
                            onSelect: () => setPending({ kind: 'archive', item }),
                          },
                          {
                            label: 'Restore from archive',
                            icon: <ArchiveRestore className="size-4" />,
                            hidden: item.status !== 'archived',
                            onSelect: () =>
                              void run(
                                () => unarchiveInvitation(item.id),
                                `“${item.title}” restored as a draft`,
                              ),
                          },
                          {
                            label: 'Move to trash',
                            icon: <Trash2 className="size-4" />,
                            tone: 'danger',
                            onSelect: () => setPending({ kind: 'trash', item }),
                          },
                          {
                            label: 'Delete permanently',
                            icon: <Trash2 className="size-4" />,
                            tone: 'danger',
                            hidden: item.status !== 'draft',
                            onSelect: () => setToDelete(item),
                          },
                        ]}
                      />
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {list.data && total > PAGE_SIZE ? (
          <div className="border-line flex items-center justify-between gap-3 border-t px-4 py-3 text-sm sm:px-6">
            <span className="text-muted">
              Page {page} of {pages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={<ChevronLeft className="size-3.5" />}
                disabled={page <= 1}
                onClick={() => setParam('page', String(page - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= pages}
                onClick={() => setParam('page', String(page + 1))}
              >
                Next <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
      {list.data ? (
        <p className="text-muted mt-3 text-xs" aria-live="polite">
          {pluralize(total, 'invitation')}
        </p>
      ) : null}

      <ShareDialog
        open={!!share}
        onClose={() => setShare(null)}
        url={share ? publicInvitationUrl(share.slug) : ''}
        slug={share?.slug ?? ''}
        title={share?.title ?? ''}
        summary={share?.event ? eventSummaryLine({ ...share.event, end_at: null }) || undefined : undefined}
        published={share?.status === 'published'}
      />

      <DuplicateDialog
        source={dup}
        onClose={() => setDup(null)}
        onDone={(id) => {
          setDup(null);
          navigate(`/admin/invitations/${id}/edit`);
        }}
      />

      <ConfirmDialog
        open={pending?.kind === 'trash'}
        title="Move to trash?"
        description={
          <>
            <strong>{pending?.item.title}</strong> will be hidden from guests and moved to the trash. You can
            restore it later.
          </>
        }
        confirmLabel="Move to trash"
        loading={busy}
        onConfirm={() =>
          pending &&
          void run(() => trashInvitation(pending.item.id), `Moved “${pending.item.title}” to the trash`).then(
            (ok) => {
              if (ok && pending.item.status === 'published')
                void requestSiteRebuild(pending.item.slug, 'trash');
              setPending(null);
            },
          )
        }
        onClose={() => setPending(null)}
      />
      <ConfirmDialog
        open={pending?.kind === 'archive'}
        title="Archive invitation?"
        tone="primary"
        description={
          <>
            <strong>{pending?.item.title}</strong> will be taken offline and kept in Archived. Restoring
            brings it back as a draft.
          </>
        }
        confirmLabel="Archive"
        loading={busy}
        onConfirm={() =>
          pending &&
          void run(() => archiveInvitation(pending.item.id), `Archived “${pending.item.title}”`).then(
            (ok) => {
              if (ok && pending.item.status === 'published')
                void requestSiteRebuild(pending.item.slug, 'archive');
              setPending(null);
            },
          )
        }
        onClose={() => setPending(null)}
      />
      <TypedDeleteDialog
        target={toDelete}
        loading={busy}
        onClose={() => setToDelete(null)}
        onConfirm={() =>
          toDelete &&
          void run(
            () => deleteInvitationPermanently(toDelete),
            `Deleted “${toDelete.title}” permanently`,
          ).then((ok) => ok && setToDelete(null))
        }
      />
    </>
  );
}
