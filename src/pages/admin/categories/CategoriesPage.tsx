import { useMemo, useState } from 'react';
import { FolderTree, Lock, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAsync } from '@/hooks/useAsync';
import {
  deleteCategory,
  fetchCategories,
  type CategoryWithUsage,
  type EventCategory,
} from '@/lib/api/categories';
import { CATEGORY_GROUPS, categoryGroupLabel } from '@/lib/catalog/categories';
import { toAppError } from '@/lib/errors';
import { pluralize } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { CategoryFormDialog } from './CategoryFormDialog';

function deleteBlockReason(c: CategoryWithUsage): string | null {
  if (c.is_system) return 'Built-in categories cannot be deleted.';
  if (c.invitation_count > 0) return `Used by ${pluralize(c.invitation_count, 'invitation')}.`;
  if (c.template_count > 0) return `Used by ${pluralize(c.template_count, 'template')}.`;
  return null;
}

function CategoryRow({
  c,
  onEdit,
  onDelete,
}: {
  c: CategoryWithUsage;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const blocked = deleteBlockReason(c);
  return (
    <li
      className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center"
      data-testid="category-row"
      data-slug={c.slug}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-ink font-medium">{c.name}</h3>
          {c.is_system ? (
            <Badge tone="gold">
              <Lock className="size-3" aria-hidden /> Built-in
            </Badge>
          ) : (
            <Badge tone="accent">Custom</Badge>
          )}
        </div>
        <p className="text-muted mt-0.5 truncate text-sm">
          <span className="font-mono text-xs">{c.slug}</span>
          {c.description ? <> · {c.description}</> : null}
        </p>
        <p className="text-muted mt-1 text-xs">
          {pluralize(c.recommended_sections.length, 'recommended section')} ·{' '}
          {pluralize(c.invitation_count, 'invitation')} · {pluralize(c.template_count, 'template')}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={<Pencil className="size-3.5" />}
          onClick={onEdit}
          aria-label={`Edit ${c.name}`}
        >
          Edit
        </Button>
        <Button
          variant="ghost"
          size="sm"
          icon={<Trash2 className="size-3.5" />}
          onClick={onDelete}
          disabled={!!blocked}
          title={blocked ?? undefined}
          aria-label={blocked ? `Cannot delete ${c.name}: ${blocked}` : `Delete ${c.name}`}
          className="hover:text-danger"
        >
          Delete
        </Button>
      </div>
    </li>
  );
}

export function CategoriesPage() {
  const categories = useAsync(fetchCategories, []);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [editing, setEditing] = useState<EventCategory | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<CategoryWithUsage | null>(null);
  const [deleting, setDeleting] = useState(false);

  const all = useMemo(() => categories.data ?? [], [categories.data]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter(
      (c) =>
        (!group || c.group_key === group) &&
        (!q ||
          c.name.toLowerCase().includes(q) ||
          c.slug.includes(q) ||
          (c.description ?? '').toLowerCase().includes(q)),
    );
  }, [all, query, group]);

  const grouped = useMemo(
    () =>
      CATEGORY_GROUPS.map((g) => ({ ...g, items: filtered.filter((c) => c.group_key === g.key) })).filter(
        (g) => g.items.length > 0,
      ),
    [filtered],
  );

  const nextSortOrder = (groupKey: string) =>
    all.filter((c) => c.group_key === groupKey).reduce((max, c) => Math.max(max, c.sort_order), -1) + 1;

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteCategory(toDelete.id);
      toast.success(`Deleted “${toDelete.name}”`);
      setToDelete(null);
      categories.reload();
    } catch (err) {
      toast.error(toAppError(err, 'Could not delete the category.').message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Event categories"
        description="Group invitations by event type. Built-in categories are protected; add your own for anything else."
        actions={
          <Button icon={<Plus className="size-4" />} onClick={openCreate}>
            New category
          </Button>
        }
      />

      <Card>
        <div className="border-line flex flex-col gap-3 border-b px-5 py-3.5 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search categories</span>
            <Search
              className="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, slug or description"
              className="border-line-strong bg-surface focus:border-accent focus:ring-accent/15 h-10 w-full rounded-xl border pr-3 pl-9 text-sm focus:ring-3 focus:outline-none"
            />
          </label>
          <label className="text-ink-soft flex items-center gap-2 text-sm">
            <span className="sr-only sm:not-sr-only">Group</span>
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              className="border-line-strong bg-surface h-10 rounded-xl border px-3 text-sm"
              aria-label="Filter by group"
            >
              <option value="">All groups</option>
              {CATEGORY_GROUPS.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {categories.status === 'error' && !categories.data ? (
          <ErrorState
            title="Could not load categories"
            message={categories.error.message}
            onRetry={categories.reload}
          />
        ) : !categories.data ? (
          <ul aria-busy="true" aria-label="Loading categories" className="divide-line divide-y">
            {Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="space-y-2 px-5 py-4">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-64" />
              </li>
            ))}
          </ul>
        ) : all.length === 0 ? (
          <EmptyState
            icon={<FolderTree className="size-5" />}
            title="No categories yet"
            description="Create your first event category to start organising invitations."
            action={
              <Button icon={<Plus className="size-4" />} onClick={openCreate}>
                New category
              </Button>
            }
          />
        ) : grouped.length === 0 ? (
          <EmptyState
            icon={<Search className="size-5" />}
            title="No matching categories"
            description="Try a different search or group."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery('');
                  setGroup('');
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className={categories.status === 'loading' ? 'opacity-60 transition-opacity' : undefined}>
            {grouped.map((g) => (
              <section key={g.key} aria-labelledby={`group-${g.key}`}>
                <h2
                  id={`group-${g.key}`}
                  className="border-line bg-canvas/70 text-muted border-b px-5 py-2 text-xs font-semibold tracking-[0.1em] uppercase"
                >
                  {categoryGroupLabel(g.key)} <span className="font-normal">({g.items.length})</span>
                </h2>
                <ul className="divide-line border-line divide-y border-b last:border-b-0">
                  {g.items.map((c) => (
                    <CategoryRow
                      key={c.id}
                      c={c}
                      onEdit={() => {
                        setEditing(c);
                        setFormOpen(true);
                      }}
                      onDelete={() => setToDelete(c)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>
      {categories.data ? (
        <p className="text-muted mt-3 text-xs">
          {pluralize(all.length, 'category', 'categories')} · {all.filter((c) => !c.is_system).length} custom
        </p>
      ) : null}

      <CategoryFormDialog
        open={formOpen}
        category={editing}
        nextSortOrder={nextSortOrder}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          categories.reload();
        }}
      />

      <ConfirmDialog
        open={!!toDelete}
        title="Delete category?"
        description={
          <>
            <strong>{toDelete?.name}</strong> will be permanently deleted. This cannot be undone.
          </>
        }
        confirmLabel="Delete category"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}
