import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, LayoutTemplate, Pencil, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAsync } from '@/hooks/useAsync';
import { fetchCategories } from '@/lib/api/categories';
import {
  deleteCustomTemplate,
  fetchTemplates,
  updateCustomTemplate,
  type TemplateRow,
} from '@/lib/api/templates';
import { CATEGORY_GROUPS } from '@/lib/catalog/categories';
import { toAppError } from '@/lib/errors';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { SubTabs } from '@/components/ui/SubTabs';
import { DESIGN_TABS } from '@/layouts/areaTabs';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { Toggle } from '@/components/ui/Toggle';
import { TemplatePreviewThumb } from '@/features/renderer';

function EditTemplateDialog({
  template,
  onClose,
  onSaved,
}: {
  template: TemplateRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const categories = useAsync(fetchCategories, []);
  const [name, setName] = useState(template?.name ?? '');
  const [description, setDescription] = useState(template?.description ?? '');
  const [categoryId, setCategoryId] = useState(template?.category_id ?? '');
  const [active, setActive] = useState(template?.is_active ?? true);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!template) return;
    if (name.trim().length < 2) return setError('Name must be at least 2 characters');
    setBusy(true);
    try {
      await updateCustomTemplate(template.id, {
        name,
        description,
        categoryId: categoryId || null,
        isActive: active,
      });
      toast.success('Template updated');
      onSaved();
    } catch (err) {
      setError(toAppError(err).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={!!template}
      onClose={onClose}
      title="Edit template"
      size="sm"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={busy}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <TextField
          label="Name"
          value={name}
          error={error}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <TextAreaField
          label="Description"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <SelectField label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">No category</option>
          {(categories.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <Toggle
          label="Show in the template picker"
          description="Inactive templates are hidden when creating invitations."
          checked={active}
          onChange={setActive}
        />
        <p className="text-muted text-xs">
          To change the design itself, create an invitation from this template, edit it, then use “Save as
          template”. Editing a template never changes invitations already created from it.
        </p>
      </div>
    </Dialog>
  );
}

export function TemplatesPage() {
  const navigate = useNavigate();
  const templates = useAsync(fetchTemplates, []);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [kind, setKind] = useState<'all' | 'system' | 'custom'>('all');
  const [editing, setEditing] = useState<TemplateRow | null>(null);
  const [toDelete, setToDelete] = useState<TemplateRow | null>(null);
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (templates.data ?? []).filter(
      (t) =>
        (kind === 'all' || (kind === 'system') === t.is_system) &&
        (!group || t.category?.group_key === group) &&
        (!q ||
          t.name.toLowerCase().includes(q) ||
          (t.description ?? '').toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.includes(q))),
    );
  }, [templates.data, query, group, kind]);

  return (
    <>
      <PageHeader
        title="Templates"
        description="Starting points for new invitations. Creating an invitation copies the template, so templates and invitations stay independent."
      />
      <SubTabs label="Designs" tabs={DESIGN_TABS} />
      <Card className="mb-5">
        <div className="grid gap-3 px-4 py-3.5 sm:px-5 md:grid-cols-[1fr_auto_auto]">
          <label className="relative">
            <span className="sr-only">Search templates</span>
            <Search className="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, style or tag"
              className="border-line-strong bg-surface h-10 w-full rounded-xl border pr-3 pl-9 text-sm"
            />
          </label>
          <select
            aria-label="Filter by group"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            className="border-line-strong bg-surface h-10 rounded-xl border px-3 text-sm"
          >
            <option value="">All occasions</option>
            {CATEGORY_GROUPS.map((g) => (
              <option key={g.key} value={g.key}>
                {g.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by type"
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
            className="border-line-strong bg-surface h-10 rounded-xl border px-3 text-sm"
          >
            <option value="all">Built-in and custom</option>
            <option value="system">Built-in only</option>
            <option value="custom">My templates</option>
          </select>
        </div>
      </Card>

      {templates.status === 'error' && !templates.data ? (
        <Card>
          <ErrorState message={templates.error.message} onRetry={templates.reload} />
        </Card>
      ) : !templates.data ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-72 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<LayoutTemplate className="size-5" />}
            title={kind === 'custom' ? 'No custom templates yet' : 'No matching templates'}
            description={
              kind === 'custom'
                ? 'Open any invitation and choose “Save as template” in the last step.'
                : 'Try a different search or filter.'
            }
          />
        </Card>
      ) : (
        <ul
          className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
          aria-label="Templates"
        >
          {filtered.map((t) => (
            <li
              key={t.id}
              data-testid="template-tile"
              data-slug={t.slug}
              className="border-line bg-surface shadow-card flex flex-col overflow-hidden rounded-2xl border"
            >
              <div className="bg-sunken aspect-[4/5] w-full overflow-hidden">
                <TemplatePreviewThumb
                  templateSlug={t.slug}
                  themeJson={t.theme_json}
                  sectionsJson={t.sections_json}
                />
              </div>
              <div className="flex flex-1 flex-col gap-2 p-3.5">
                <div>
                  <h3 className="text-ink font-medium">{t.name}</h3>
                  <p className="text-muted line-clamp-2 text-xs">{t.description}</p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {t.is_system ? <Badge tone="gold">Built-in</Badge> : <Badge tone="accent">Custom</Badge>}
                  {t.category ? <Badge>{t.category.name}</Badge> : null}
                  {!t.is_active ? <Badge tone="warning">Inactive</Badge> : null}
                </div>
                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  <Button size="sm" onClick={() => navigate(`/admin/invitations/new?template=${t.id}`)}>
                    Use template
                  </Button>
                  {t.is_system ? (
                    <a
                      href={`${import.meta.env.BASE_URL}preview/template/${t.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-ink-soft hover:bg-sunken inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm"
                    >
                      Preview <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Pencil className="size-3.5" />}
                        onClick={() => setEditing(t)}
                        aria-label={`Edit ${t.name}`}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="hover:text-danger"
                        icon={<Trash2 className="size-3.5" />}
                        onClick={() => setToDelete(t)}
                        aria-label={`Delete ${t.name}`}
                      >
                        Delete
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing ? (
        <EditTemplateDialog
          key={editing.id}
          template={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            templates.reload();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={!!toDelete}
        title="Delete template?"
        description={
          <>
            <strong>{toDelete?.name}</strong> will be deleted. Invitations created from it are not affected.
          </>
        }
        confirmLabel="Delete template"
        loading={busy}
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          if (!toDelete) return;
          setBusy(true);
          deleteCustomTemplate(toDelete.id).then(
            () => {
              toast.success(`Deleted “${toDelete.name}”`);
              setToDelete(null);
              setBusy(false);
              templates.reload();
            },
            (err: unknown) => {
              toast.error(toAppError(err).message);
              setBusy(false);
            },
          );
        }}
      />
    </>
  );
}
