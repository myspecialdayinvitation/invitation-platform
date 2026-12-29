import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, FilePlus2, Plus, Search } from 'lucide-react';
import type { CategoryWithUsage, EventCategory } from '@/lib/api/categories';
import type { TemplateRow } from '@/lib/api/templates';
import { CATEGORY_GROUPS } from '@/lib/catalog/categories';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { TemplatePreviewThumb } from '@/features/renderer';
import { CategoryFormDialog } from '@/pages/admin/categories/CategoryFormDialog';

export type StartMode = 'template' | 'blank' | 'duplicate';

export interface OccasionValue {
  categoryId: string | null;
  start: StartMode;
  templateId: string | null;
}

export function CategoryPicker({
  categories,
  value,
  onChange,
  onCreated,
}: {
  categories: CategoryWithUsage[];
  value: string | null;
  onChange: (id: string) => void;
  onCreated: (c: EventCategory) => void;
}) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const q = query.trim().toLowerCase();
  const groups = CATEGORY_GROUPS.map((g) => ({
    ...g,
    items: categories.filter((c) => c.group_key === g.key && (!q || c.name.toLowerCase().includes(q))),
  })).filter((g) => g.items.length > 0);

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search occasions</span>
          <Search className="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search occasions (e.g. wedding, baptism)"
            className="border-line-strong bg-surface focus:border-accent focus:ring-accent/15 h-10 w-full rounded-xl border pr-3 pl-9 text-sm focus:ring-3 focus:outline-none"
          />
        </label>
        <Button
          variant="secondary"
          size="sm"
          icon={<Plus className="size-3.5" />}
          onClick={() => setCreating(true)}
        >
          Custom occasion
        </Button>
      </div>
      <div className="space-y-4" role="radiogroup" aria-label="Occasion">
        {groups.map((g) => (
          <fieldset key={g.key}>
            <legend className="text-muted mb-2 text-xs font-semibold tracking-[0.1em] uppercase">
              {g.label}
            </legend>
            <div className="flex flex-wrap gap-2">
              {g.items.map((c) => {
                const active = c.id === value;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChange(c.id)}
                    className={cn(
                      'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors',
                      active
                        ? 'border-accent bg-accent-soft text-accent-ink font-medium'
                        : 'border-line-strong text-ink-soft hover:border-ink/30 hover:text-ink',
                    )}
                  >
                    {active ? <Check className="size-3.5" aria-hidden /> : null}
                    {c.name}
                    {!c.is_system ? <span className="text-muted text-xs">(custom)</span> : null}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        {groups.length === 0 ? <p className="text-muted text-sm">No occasions match “{query}”.</p> : null}
      </div>
      <CategoryFormDialog
        open={creating}
        category={null}
        nextSortOrder={(gk) => categories.filter((c) => c.group_key === gk).length}
        onClose={() => setCreating(false)}
        onSaved={(c) => {
          setCreating(false);
          onCreated(c);
        }}
      />
    </div>
  );
}

export function TemplateGallery({
  templates,
  category,
  selectedId,
  onSelect,
  blankSelected,
  onBlank,
}: {
  templates: TemplateRow[];
  category: CategoryWithUsage | null;
  selectedId: string | null;
  onSelect: (t: TemplateRow) => void;
  blankSelected?: boolean;
  onBlank?: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const active = templates.filter((t) => t.is_active);
  const matching = useMemo(
    () =>
      category
        ? active.filter((t) => t.category_id === category.id || t.category?.group_key === category.group_key)
        : active,
    [active, category],
  );
  const shown = showAll || matching.length === 0 ? active : matching;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted text-sm">
          {showAll || !category || matching.length === 0
            ? `All ${active.length} templates`
            : `${matching.length} template${matching.length === 1 ? '' : 's'} for ${category.name}`}
        </p>
        {category && matching.length > 0 && matching.length < active.length ? (
          <button
            type="button"
            className="text-accent hover:text-accent-hover text-sm font-medium"
            onClick={() => setShowAll((s) => !s)}
          >
            {showAll ? `Only ${category.name} templates` : 'Show all templates'}
          </button>
        ) : null}
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Templates">
        {onBlank ? (
          <li>
            <button
              type="button"
              onClick={onBlank}
              aria-pressed={!!blankSelected}
              className={cn(
                'border-line-strong text-ink-soft hover:border-ink/30 flex h-full min-h-56 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-4 text-sm',
                blankSelected && 'border-accent bg-accent-soft text-accent-ink',
              )}
            >
              <FilePlus2 className="size-6" aria-hidden />
              <span className="font-medium">Blank design</span>
              <span className="text-muted text-xs">Neutral style with the recommended sections</span>
            </button>
          </li>
        ) : null}
        {shown.map((t) => {
          const selected = t.id === selectedId;
          return (
            <li key={t.id} data-testid="template-card" data-slug={t.slug}>
              <div
                className={cn(
                  'bg-surface group relative flex h-full flex-col overflow-hidden rounded-2xl border-2 transition-colors',
                  selected ? 'border-accent shadow-card' : 'border-line hover:border-ink/25',
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelect(t)}
                  aria-pressed={selected}
                  aria-label={`Use template ${t.name}`}
                  className="flex flex-1 flex-col text-left"
                >
                  <div className="bg-sunken aspect-[4/5] w-full overflow-hidden">
                    <TemplatePreviewThumb
                      templateSlug={t.slug}
                      themeJson={t.theme_json}
                      sectionsJson={t.sections_json}
                    />
                  </div>
                  <div className="p-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-ink text-sm font-medium">{t.name}</span>
                      {selected ? <Check className="text-accent size-4" aria-hidden /> : null}
                    </div>
                    <p className="text-muted mt-0.5 line-clamp-2 text-xs">{t.description}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {t.is_system ? (
                        <Badge tone="gold">Built-in</Badge>
                      ) : (
                        <Badge tone="accent">Custom</Badge>
                      )}
                      {t.category ? <Badge>{t.category.name}</Badge> : null}
                    </div>
                  </div>
                </button>
                {t.is_system ? (
                  <a
                    href={`${import.meta.env.BASE_URL}preview/template/${t.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-ink-soft hover:text-ink bg-surface/90 absolute top-2 right-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs opacity-90 shadow-sm"
                    aria-label={`Open full preview of ${t.name}`}
                  >
                    <ExternalLink className="size-3" aria-hidden /> Preview
                  </a>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function StartModeSwitch({ value, onChange }: { value: StartMode; onChange: (m: StartMode) => void }) {
  const opts: { key: StartMode; label: string; icon: React.ReactNode }[] = [
    { key: 'template', label: 'Template or blank', icon: <FilePlus2 className="size-4" /> },
    { key: 'duplicate', label: 'Duplicate an existing invitation', icon: <Copy className="size-4" /> },
  ];
  const current = value === 'blank' ? 'template' : value;
  return (
    <div
      role="radiogroup"
      aria-label="How do you want to start?"
      className="bg-sunken inline-flex flex-wrap rounded-xl p-1"
    >
      {opts.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={current === o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium',
            current === o.key ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}
