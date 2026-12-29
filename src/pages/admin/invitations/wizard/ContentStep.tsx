import { useMemo, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  ChevronDown,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Badge, Card } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { useAsync } from '@/hooks/useAsync';
import { createSnippet, fetchSnippets, type SectionSnippet } from '@/lib/api/templates';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import {
  blankSections,
  hasContentSections,
  makeSection,
  type InvitationDraft,
  type SectionInstance,
} from '@/features/invitations/model';
import {
  SECTION_DEF_LIST,
  getSectionDef,
  readSectionContent,
  type SectionDef,
} from '@/features/sections/registry';
import { ProgramEditor } from './ProgramEditor';
import { SectionFieldsForm } from './SectionFieldsForm';
import { LIVE_SECTIONS_KEY, type DraftValidation } from './validation';

function SectionRow({
  section,
  index,
  count,
  expanded,
  errors,
  onToggleExpand,
  onChange,
  onMove,
  onRemove,
  onSaveSnippet,
  children,
}: {
  section: SectionInstance;
  index: number;
  count: number;
  expanded: boolean;
  errors: string[] | undefined;
  onToggleExpand: () => void;
  onChange: (patch: Partial<SectionInstance>) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
  onSaveSnippet: () => void;
  children?: React.ReactNode;
}) {
  const def = getSectionDef(section.type);
  const label = def?.label ?? section.type;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
  });
  const panelId = `section-panel-${section.id}`;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid="section-row"
      data-type={section.type}
      className={cn(
        'border-line bg-surface rounded-2xl border',
        isDragging && 'shadow-pop relative z-10',
        !section.is_visible && 'bg-canvas',
      )}
    >
      <div className="flex items-center gap-1.5 p-2 sm:gap-2">
        <button
          type="button"
          className="text-muted hover:bg-sunken flex size-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg active:cursor-grabbing"
          aria-label={`Reorder ${label}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={expanded}
          aria-controls={panelId}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-1.5 text-left"
        >
          <span className="text-muted w-5 shrink-0 text-xs tabular-nums">{index + 1}.</span>
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                'block truncate text-sm font-medium',
                section.is_visible ? 'text-ink' : 'text-muted',
              )}
            >
              {label}
            </span>
            {section.title ? (
              <span className="text-muted block truncate text-xs">“{section.title}”</span>
            ) : null}
          </span>
          {def?.availability === 'placeholder' ? (
            <Badge tone="warning">{def.milestone === 'later' ? 'Not built yet' : def.milestone}</Badge>
          ) : null}
          {errors?.length ? (
            <AlertCircle className="text-danger size-4 shrink-0" aria-label="Has errors" />
          ) : null}
          {!section.is_visible ? <Badge>Hidden</Badge> : null}
          <ChevronDown
            className={cn('text-muted size-4 shrink-0 transition-transform', expanded && 'rotate-180')}
          />
        </button>
        <div className="hidden items-center sm:flex">
          <button
            type="button"
            className="text-muted hover:bg-sunken rounded-lg p-2 disabled:opacity-40"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            aria-label={`Move ${label} up`}
          >
            <ArrowUp className="size-4" />
          </button>
          <button
            type="button"
            className="text-muted hover:bg-sunken rounded-lg p-2 disabled:opacity-40"
            onClick={() => onMove(1)}
            disabled={index === count - 1}
            aria-label={`Move ${label} down`}
          >
            <ArrowDown className="size-4" />
          </button>
        </div>
        <button
          type="button"
          className="text-muted hover:bg-sunken rounded-lg p-2"
          onClick={() => onChange({ is_visible: !section.is_visible })}
          aria-pressed={!section.is_visible}
          aria-label={section.is_visible ? `Hide ${label}` : `Show ${label}`}
        >
          {section.is_visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
        </button>
      </div>
      {expanded ? (
        <div id={panelId} className="border-line space-y-4 border-t px-4 py-4">
          {def?.description ? <p className="text-muted text-sm">{def.description}</p> : null}
          {def?.availability === 'placeholder' ? (
            <p className="bg-warning-soft text-warning rounded-xl px-3 py-2 text-sm">
              Shown as a labelled placeholder in previews and hidden on the public page{' '}
              {def.milestone === 'later' ? 'until this feature is built' : `until milestone ${def.milestone}`}
              .
            </p>
          ) : null}
          {def?.usesEvent ? (
            <p className="text-ink-soft text-xs">
              Uses from Event info: <strong>{def.usesEvent}</strong>
            </p>
          ) : null}
          <TextField
            label="Section heading"
            value={section.title ?? ''}
            maxLength={200}
            hint={
              def?.defaultTitle ? `Default: “${def.defaultTitle}”. Leave empty for no heading.` : undefined
            }
            onChange={(e) => onChange({ title: e.target.value === '' ? null : e.target.value })}
          />
          {def ? (
            <SectionFieldsForm
              fields={def.fields}
              values={section.content}
              onChange={(content) => onChange({ content })}
            />
          ) : (
            <p className="text-danger text-sm">Unknown section type “{section.type}”.</p>
          )}
          {children}
          {errors?.length ? (
            <ul role="alert" className="text-danger list-disc pl-5 text-sm">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
          <div className="border-line flex flex-wrap gap-2 border-t pt-3">
            <Button
              variant="ghost"
              size="sm"
              icon={<BookmarkPlus className="size-3.5" />}
              onClick={onSaveSnippet}
            >
              Save as reusable section
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="hover:text-danger ml-auto"
              icon={<Trash2 className="size-3.5" />}
              onClick={onRemove}
            >
              Remove section
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function AddSectionDialog({
  open,
  recommended,
  existing,
  onClose,
  onAdd,
  onAddSnippet,
}: {
  open: boolean;
  recommended: readonly string[];
  existing: SectionInstance[];
  onClose: () => void;
  onAdd: (type: string) => void;
  onAddSnippet: (s: SectionSnippet) => void;
}) {
  const snippets = useAsync(() => (open ? fetchSnippets() : Promise.resolve([])), [open]);
  const present = new Set(existing.map((s) => s.type));
  const rec = SECTION_DEF_LIST.filter((d) => recommended.includes(d.type));
  const others = SECTION_DEF_LIST.filter((d) => !recommended.includes(d.type));
  const item = (d: SectionDef, highlight: boolean) => {
    const blocked = d.singleton && present.has(d.type);
    return (
      <li key={d.type}>
        <button
          type="button"
          disabled={blocked}
          onClick={() => onAdd(d.type)}
          aria-label={`Add ${d.label}`}
          className={cn(
            'flex h-full w-full flex-col items-start gap-0.5 rounded-lg border px-3 py-2.5 text-left disabled:cursor-not-allowed disabled:opacity-50',
            highlight
              ? 'border-accent/40 bg-accent-soft/60 hover:border-accent'
              : 'border-line hover:border-ink/25',
          )}
        >
          <span className="text-ink flex items-center gap-1.5 text-sm font-medium">
            {d.label}
            {d.availability === 'placeholder' ? (
              <Badge tone="warning">{d.milestone === 'later' ? 'Not built yet' : d.milestone}</Badge>
            ) : null}
            {present.has(d.type) && !blocked ? <span className="text-muted text-xs">(added)</span> : null}
          </span>
          <span className="text-muted text-xs">{blocked ? 'Already added' : d.description}</span>
        </button>
      </li>
    );
  };
  return (
    <Dialog open={open} onClose={onClose} title="Add a section" size="lg">
      <div className="space-y-5">
        {rec.length ? (
          <section>
            <h3 className="text-accent-ink mb-2 flex items-center gap-1.5 text-[0.9375rem] font-medium">
              <Sparkles className="size-4" aria-hidden /> Recommended for this occasion
            </h3>
            <ul className="grid gap-2 sm:grid-cols-2">{rec.map((d) => item(d, true))}</ul>
          </section>
        ) : null}
        {snippets.data && snippets.data.length ? (
          <section>
            <h3 className="text-ink-soft mb-2 text-[0.9375rem] font-medium">Your reusable sections</h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {snippets.data.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => onAddSnippet(s)}
                    className="border-line hover:border-ink/25 flex w-full flex-col items-start rounded-lg border px-3 py-2.5 text-left"
                  >
                    <span className="text-ink text-sm font-medium">{s.name}</span>
                    <span className="text-muted text-xs">{getSectionDef(s.type)?.label ?? s.type}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <section>
          <h3 className="text-ink-soft mb-2 text-[0.9375rem] font-medium">All sections</h3>
          <ul className="grid gap-2 sm:grid-cols-2">{others.map((d) => item(d, false))}</ul>
        </section>
      </div>
    </Dialog>
  );
}

export function ContentStep({
  draft,
  recommended,
  validation,
  onChange,
}: {
  draft: InvitationDraft;
  recommended: readonly string[];
  validation: DraftValidation;
  onChange: (updater: (d: InvitationDraft) => InvitationDraft) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [snippetFor, setSnippetFor] = useState<SectionInstance | null>(null);
  const [snippetName, setSnippetName] = useState('');
  const [savingSnippet, setSavingSnippet] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const sections = draft.sections;
  const ids = useMemo(() => sections.map((s) => s.id), [sections]);

  const setSections = (fn: (s: SectionInstance[]) => SectionInstance[]) =>
    onChange((d) => ({ ...d, sections: fn(d.sections) }));

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    setSections((list) => {
      const from = list.findIndex((s) => s.id === e.active.id);
      const to = list.findIndex((s) => s.id === e.over!.id);
      return from < 0 || to < 0 ? list : arrayMove(list, from, to);
    });
  };

  const remove = (s: SectionInstance) => {
    const index = sections.findIndex((x) => x.id === s.id);
    setSections((list) => list.filter((x) => x.id !== s.id));
    toast(`Removed “${getSectionDef(s.type)?.label ?? s.type}”`, {
      action: {
        label: 'Undo',
        onClick: () =>
          setSections((list) =>
            list.some((x) => x.id === s.id) ? list : [...list.slice(0, index), s, ...list.slice(index)],
          ),
      },
    });
  };

  const add = (section: SectionInstance) => {
    // Insert before the footer when there is one, so the footer stays last.
    setSections((list) => {
      const footer = list.findIndex((x) => x.type === 'footer');
      return footer >= 0 ? [...list.slice(0, footer), section, ...list.slice(footer)] : [...list, section];
    });
    setExpanded(section.id);
    setAdding(false);
  };

  const saveSnippet = async () => {
    if (!snippetFor || !snippetName.trim()) return;
    setSavingSnippet(true);
    try {
      await createSnippet(snippetName, snippetFor);
      toast.success(`Saved “${snippetName.trim()}” to reusable sections`);
      setSnippetFor(null);
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setSavingSnippet(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-medium">Sections</h3>
            <p className="text-muted text-sm">
              Drag the handle (or focus it and use Space + arrow keys) to reorder. Hidden sections stay saved
              but guests don’t see them.
            </p>
          </div>
          <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
            Add section
          </Button>
        </div>
        {validation.sections[LIVE_SECTIONS_KEY] ? (
          <p
            className="bg-warning-soft text-warning mb-3 flex items-start gap-2 rounded-xl px-3 py-2 text-sm"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {validation.sections[LIVE_SECTIONS_KEY][0]}
          </p>
        ) : null}
        {!hasContentSections(sections) ? (
          <div className="border-line-strong mb-3 rounded-xl border border-dashed p-5 text-center">
            <p className="text-ink font-medium">
              {sections.length === 0 ? 'No sections yet' : 'No visible sections yet'}
            </p>
            <p className="text-muted mx-auto mt-1 max-w-md text-sm">
              Guests only see a simple card until you add sections. Start with the essentials: headline,
              message, date and time, venue with map, countdown, RSVP and a closing note.
            </p>
            <Button
              className="mt-3"
              icon={<Sparkles className="size-4" />}
              onClick={() =>
                setSections((list) => {
                  const have = new Set(list.map((x) => x.type));
                  const extra = blankSections(recommended).filter((x) => !have.has(x.type));
                  return [...list.map((x) => ({ ...x, is_visible: true })), ...extra];
                })
              }
            >
              Add the essential sections
            </Button>
          </div>
        ) : null}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ol className="space-y-2" aria-label="Sections">
              {sections.map((s, i) => (
                <SectionRow
                  key={s.id}
                  section={s}
                  index={i}
                  count={sections.length}
                  expanded={expanded === s.id}
                  errors={validation.sections[s.id]}
                  onToggleExpand={() => setExpanded((e) => (e === s.id ? null : s.id))}
                  onChange={(patch) =>
                    setSections((list) => list.map((x) => (x.id === s.id ? { ...x, ...patch } : x)))
                  }
                  onMove={(dir) =>
                    setSections((list) => {
                      const j = i + dir;
                      return j < 0 || j >= list.length ? list : arrayMove(list, i, j);
                    })
                  }
                  onRemove={() => remove(s)}
                  onSaveSnippet={() => {
                    setSnippetName(s.title || getSectionDef(s.type)?.label || s.type);
                    setSnippetFor(s);
                  }}
                >
                  {s.type === 'program' ? (
                    <ProgramEditor
                      items={draft.program}
                      errors={validation.program}
                      onChange={(program) => onChange((d) => ({ ...d, program }))}
                    />
                  ) : null}
                </SectionRow>
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      </Card>

      <AddSectionDialog
        open={adding}
        recommended={recommended}
        existing={sections}
        onClose={() => setAdding(false)}
        onAdd={(type) => add(makeSection(type))}
        onAddSnippet={(sn) =>
          add(
            makeSection(sn.type, {
              title: sn.title,
              content: readSectionContent(sn.type, sn.content),
            }),
          )
        }
      />

      <Dialog
        open={!!snippetFor}
        onClose={() => setSnippetFor(null)}
        title="Save as reusable section"
        description="A copy is saved to your library. Editing it later never changes this invitation."
        size="sm"
        dismissible={!savingSnippet}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSnippetFor(null)} disabled={savingSnippet}>
              Cancel
            </Button>
            <Button onClick={() => void saveSnippet()} loading={savingSnippet} disabled={!snippetName.trim()}>
              Save
            </Button>
          </>
        }
      >
        <TextField
          label="Name"
          value={snippetName}
          onChange={(e) => setSnippetName(e.target.value)}
          autoFocus
        />
      </Dialog>
    </div>
  );
}
