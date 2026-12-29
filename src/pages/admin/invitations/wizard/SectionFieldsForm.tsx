import { useId, useState } from 'react';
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
import { ArrowDown, ArrowUp, GripVertical, Images, Plus, Trash2 } from 'lucide-react';
import { TextAreaField, TextField } from '@/components/ui/Field';
import { Toggle } from '@/components/ui/Toggle';
import { Button } from '@/components/ui/Button';
import {
  emptyListItem,
  HEX_COLOR,
  type FieldSpec,
  type ListFieldSpec,
  type ScalarFieldSpec,
} from '@/features/sections/fields';
import { MediaField } from '@/features/media/MediaField';
import { MediaPickerDialog } from '@/features/media/MediaPickerDialog';
import { metaKey, readMeta, type MediaMeta } from '@/features/media/meta';
import { selectionFromItem } from '@/lib/api/media';
import { cn } from '@/lib/utils';

type Values = Record<string, unknown>;

function ScalarInput({
  spec,
  value,
  onChange,
  idPrefix,
  meta,
  onMedia,
}: {
  spec: ScalarFieldSpec;
  value: unknown;
  onChange: (v: unknown) => void;
  idPrefix: string;
  /** `<key>Meta` value (image / video fields) */
  meta?: unknown;
  /** sets value + meta together (image / video fields) */
  onMedia?: (url: string, meta: MediaMeta | undefined) => void;
}) {
  const id = `${idPrefix}-${spec.key}`;
  switch (spec.kind) {
    case 'image':
    case 'video':
      return (
        <MediaField
          id={id}
          label={spec.label}
          hint={spec.hint}
          kind={spec.kind}
          role={spec.role}
          aspect={spec.aspect}
          value={(value as string) ?? ''}
          meta={readMeta(meta)}
          onChange={(url, m) => (onMedia ? onMedia(url, m) : onChange(url))}
        />
      );
    case 'text':
      return (
        <TextField
          id={id}
          label={spec.label}
          hint={spec.hint}
          placeholder={spec.placeholder}
          maxLength={spec.max}
          value={(value as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'textarea':
      return (
        <TextAreaField
          id={id}
          label={spec.label}
          hint={spec.hint}
          placeholder={spec.placeholder}
          rows={spec.rows ?? 3}
          maxLength={spec.max}
          value={(value as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'url': {
      const v = (value as string) ?? '';
      const bad = v !== '' && !/^https?:\/\/\S+$/i.test(v);
      return (
        <div className="flex items-start gap-3">
          <TextField
            id={id}
            type="url"
            inputMode="url"
            label={spec.label}
            hint={spec.hint}
            placeholder={spec.placeholder}
            value={v}
            error={bad ? 'Enter a full link starting with https://' : undefined}
            onChange={(e) => onChange(e.target.value.trim())}
            wrapperClassName="flex-1"
          />
        </div>
      );
    }
    case 'select':
      return (
        <label className="block space-y-1.5 text-sm" htmlFor={id}>
          <span className="text-ink-soft block font-medium">{spec.label}</span>
          <select
            id={id}
            value={(value as string) ?? spec.default}
            onChange={(e) => onChange(e.target.value)}
            className="border-line-strong bg-surface h-11 w-full rounded-xl border px-3"
          >
            {spec.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      );
    case 'boolean':
      return (
        <Toggle
          label={spec.label}
          checked={value === undefined ? spec.default : !!value}
          onChange={onChange}
        />
      );
    case 'number':
      return (
        <TextField
          id={id}
          type="number"
          label={spec.label}
          min={spec.min}
          max={spec.max}
          value={(value as number) ?? spec.default}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      );
    case 'color': {
      const v = (value as string) || spec.default || '#000000';
      return (
        <label className="flex items-center gap-3 text-sm" htmlFor={id}>
          <input
            id={id}
            type="color"
            value={HEX_COLOR.test(v) ? v : '#000000'}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="border-line-strong size-10 rounded-lg border p-0.5"
          />
          <span className="text-ink-soft font-medium">{spec.label}</span>
          <span className="text-muted font-mono text-xs">{v}</span>
        </label>
      );
    }
  }
}

function mediaPatch(key: string, url: string, meta: MediaMeta | undefined): Values {
  return { [key]: url, [metaKey(key)]: meta };
}

function SortableItem({
  id,
  label,
  index,
  count,
  onMove,
  onRemove,
  children,
}: {
  id: string;
  label: string;
  index: number;
  count: number;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'border-line bg-canvas/50 rounded-xl border p-3',
        isDragging && 'shadow-pop bg-surface relative z-10',
      )}
      data-testid="list-item"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="text-muted hover:bg-sunken flex size-8 cursor-grab touch-none items-center justify-center rounded-lg"
            aria-label={`Drag to reorder ${label}`}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="size-4" aria-hidden />
          </button>
          <span className="text-muted text-xs font-semibold tracking-wide uppercase">{label}</span>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            className="text-muted hover:bg-sunken rounded-lg p-1.5 disabled:opacity-40"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            aria-label={`Move ${label} up`}
          >
            <ArrowUp className="size-4" />
          </button>
          <button
            type="button"
            className="text-muted hover:bg-sunken rounded-lg p-1.5 disabled:opacity-40"
            onClick={() => onMove(1)}
            disabled={index === count - 1}
            aria-label={`Move ${label} down`}
          >
            <ArrowDown className="size-4" />
          </button>
          <button
            type="button"
            className="text-muted hover:bg-danger-soft hover:text-danger rounded-lg p-1.5"
            onClick={onRemove}
            aria-label={`Remove ${label}`}
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>
      {children}
    </li>
  );
}

function ListInput({
  spec,
  value,
  onChange,
  idPrefix,
}: {
  spec: ListFieldSpec;
  value: unknown;
  onChange: (v: unknown) => void;
  idPrefix: string;
}) {
  const items = Array.isArray(value) ? (value as Values[]) : [];
  // Position-based ids: stable while dragging (the array only changes on drop).
  const ids = items.map((_, i) => `${idPrefix}-${spec.key}-${i}`);
  const [bulkOpen, setBulkOpen] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const update = (i: number, patch: Values) =>
    onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const reorder = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    onChange(arrayMove(items, from, to));
  };
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    reorder(ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
  };
  // Lists whose first field is a photo get "Add photos from library" (multi-select).
  const photoField = spec.fields[0]?.kind === 'image' ? spec.fields[0] : null;
  const remaining = spec.max - items.length;
  return (
    <fieldset className="space-y-3">
      <legend className="text-ink-soft mb-1 text-sm font-medium">
        {spec.label}{' '}
        <span className="text-muted font-normal">
          ({items.length}/{spec.max})
        </span>
      </legend>
      {items.length === 0 ? <p className="text-muted text-sm">Nothing added yet.</p> : null}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ol className="space-y-3">
            {items.map((item, i) => (
              <SortableItem
                key={ids[i]}
                id={ids[i]!}
                label={`${spec.itemLabel} ${i + 1}`}
                index={i}
                count={items.length}
                onMove={(d) => reorder(i, i + d)}
                onRemove={() => onChange(items.filter((_, j) => j !== i))}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  {spec.fields.map((f) => (
                    <div
                      key={f.key}
                      className={
                        f.kind === 'textarea' || f.kind === 'image' || f.kind === 'video'
                          ? 'sm:col-span-2'
                          : undefined
                      }
                    >
                      <ScalarInput
                        spec={f}
                        value={item[f.key]}
                        meta={item[metaKey(f.key)]}
                        idPrefix={`${idPrefix}-${spec.key}-${i}`}
                        onChange={(v) => update(i, { [f.key]: v })}
                        onMedia={(url, m) => update(i, mediaPatch(f.key, url, m))}
                      />
                    </div>
                  ))}
                </div>
              </SortableItem>
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <div className="flex flex-wrap gap-2">
        {photoField && photoField.kind === 'image' ? (
          <Button
            variant="secondary"
            size="sm"
            icon={<Images className="size-3.5" />}
            disabled={remaining <= 0}
            onClick={() => setBulkOpen(true)}
          >
            Add photos from library
          </Button>
        ) : null}
        <Button
          variant="secondary"
          size="sm"
          icon={<Plus className="size-3.5" />}
          disabled={items.length >= spec.max}
          onClick={() => onChange([...items, emptyListItem(spec)])}
        >
          Add {spec.itemLabel.toLowerCase()}
        </Button>
      </div>
      {photoField && photoField.kind === 'image' ? (
        <MediaPickerDialog
          open={bulkOpen}
          onClose={() => setBulkOpen(false)}
          accept="image"
          multiple
          onPick={(r) => {
            if (r.kind === 'link') {
              onChange([...items, { ...emptyListItem(spec), [photoField.key]: r.url }].slice(0, spec.max));
              return;
            }
            const added = r.items.slice(0, remaining).map((m) => {
              const sel = selectionFromItem(m, photoField.role);
              const base = emptyListItem(spec);
              return {
                ...base,
                ...mediaPatch(photoField.key, sel.url, sel.meta),
                ...('alt' in base && m.alt_text ? { alt: m.alt_text } : {}),
                ...('caption' in base && m.caption ? { caption: m.caption } : {}),
              };
            });
            onChange([...items, ...added]);
          }}
        />
      ) : null}
    </fieldset>
  );
}

/** Generic editor generated from a section's field specs. */
export function SectionFieldsForm({
  fields,
  values,
  onChange,
}: {
  fields: readonly FieldSpec[];
  values: Values;
  onChange: (next: Values) => void;
}) {
  const idPrefix = useId();
  return (
    <div className="space-y-4">
      {fields.map((f) =>
        f.kind === 'list' ? (
          <ListInput
            key={f.key}
            spec={f}
            value={values[f.key]}
            idPrefix={idPrefix}
            onChange={(v) => onChange({ ...values, [f.key]: v })}
          />
        ) : (
          <ScalarInput
            key={f.key}
            spec={f}
            value={values[f.key]}
            meta={values[metaKey(f.key)]}
            idPrefix={idPrefix}
            onChange={(v) => onChange({ ...values, [f.key]: v })}
            onMedia={(url, m) => onChange({ ...values, ...mediaPatch(f.key, url, m) })}
          />
        ),
      )}
    </div>
  );
}
