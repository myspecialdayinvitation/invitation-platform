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
import { GripVertical, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextAreaField, TextField } from '@/components/ui/Field';
import { newId, type ProgramItemDraft } from '@/features/invitations/model';
import { cn } from '@/lib/utils';
import { MediaField } from '@/features/media/MediaField';
import type { FieldErrors } from './validation';

const n = (v: string): string | null => (v.trim() === '' ? null : v);

function ProgramRow({
  item,
  index,
  errors,
  onChange,
  onRemove,
}: {
  item: ProgramItemDraft;
  index: number;
  errors: FieldErrors | undefined;
  onChange: (patch: Partial<ProgramItemDraft>) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });
  const label = item.title || `Item ${index + 1}`;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid="program-item"
      className={cn('border-line bg-surface rounded-xl border p-3', isDragging && 'shadow-pop relative z-10')}
    >
      <div className="mb-2 flex items-center gap-2">
        <button
          type="button"
          className="text-muted hover:bg-sunken flex size-9 cursor-grab touch-none items-center justify-center rounded-lg"
          aria-label={`Reorder program item ${label}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
        <span className="text-ink flex-1 truncate text-sm font-medium">{label}</span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove program item ${label}`}
          className="text-muted hover:bg-danger-soft hover:text-danger rounded-lg p-2"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
        <TextField
          label="Time"
          placeholder="3:00 PM"
          value={item.time_label ?? ''}
          error={errors?.time_label}
          onChange={(e) => onChange({ time_label: n(e.target.value) })}
        />
        <TextField
          label="Title"
          value={item.title}
          error={errors?.title}
          onChange={(e) => onChange({ title: e.target.value })}
        />
        <TextAreaField
          label="Description"
          rows={2}
          value={item.description ?? ''}
          error={errors?.description}
          onChange={(e) => onChange({ description: n(e.target.value) })}
          wrapperClassName="sm:col-span-2"
        />
        <TextField
          label="Location (optional)"
          value={item.location ?? ''}
          error={errors?.location}
          onChange={(e) => onChange({ location: n(e.target.value) })}
          wrapperClassName="sm:col-span-2"
        />
        <div className="sm:col-span-2">
          <MediaField
            label="Image (optional)"
            kind="image"
            role="program"
            value={item.image_url ?? ''}
            meta={item.image_media_id ? { mediaId: item.image_media_id, role: 'program' } : undefined}
            onChange={(url, meta) => onChange({ image_url: n(url), image_media_id: meta?.mediaId ?? null })}
          />
          {errors?.image_url ? (
            <p role="alert" className="text-danger mt-1 text-sm">
              {errors.image_url}
            </p>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function ProgramEditor({
  items,
  errors,
  onChange,
}: {
  items: ProgramItemDraft[];
  errors: Record<string, FieldErrors>;
  onChange: (next: ProgramItemDraft[]) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = items.findIndex((i) => i.id === e.active.id);
    const to = items.findIndex((i) => i.id === e.over!.id);
    if (from >= 0 && to >= 0) onChange(arrayMove(items, from, to));
  };
  return (
    <div className="space-y-3">
      <h4 className="text-ink text-sm font-semibold">Program items</h4>
      {items.length === 0 ? (
        <p className="text-muted text-sm">No program items yet. Add the schedule of the day.</p>
      ) : null}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ol className="space-y-3" aria-label="Program items">
            {items.map((item, i) => (
              <ProgramRow
                key={item.id}
                item={item}
                index={i}
                errors={errors[item.id]}
                onChange={(patch) =>
                  onChange(items.map((it) => (it.id === item.id ? { ...it, ...patch } : it)))
                }
                onRemove={() => onChange(items.filter((it) => it.id !== item.id))}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <Button
        variant="secondary"
        size="sm"
        icon={<Plus className="size-3.5" />}
        disabled={items.length >= 50}
        onClick={() =>
          onChange([
            ...items,
            {
              id: newId(),
              time_label: null,
              title: '',
              description: null,
              location: null,
              image_url: null,
              image_media_id: null,
            },
          ])
        }
      >
        Add program item
      </Button>
    </div>
  );
}
