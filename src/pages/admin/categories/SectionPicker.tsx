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
import { GripVertical, Plus, X } from 'lucide-react';
import { SECTION_TYPES, sectionLabel } from '@/lib/catalog/sectionTypes';
import { cn } from '@/lib/utils';

function SortableRow({
  id,
  index,
  onRemove,
  disabled,
}: {
  id: string;
  index: number;
  onRemove: () => void;
  disabled?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'border-line bg-surface flex items-center gap-2 rounded-xl border py-1.5 pr-1.5 pl-1 text-sm',
        isDragging && 'shadow-pop relative z-10',
      )}
    >
      <button
        type="button"
        className="text-muted hover:bg-sunken flex size-8 cursor-grab touch-none items-center justify-center rounded-lg active:cursor-grabbing disabled:cursor-not-allowed"
        aria-label={`Reorder ${sectionLabel(id)}`}
        disabled={disabled}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
      <span className="text-muted w-5 text-xs tabular-nums">{index + 1}.</span>
      <span className="flex-1 truncate">{sectionLabel(id)}</span>
      <button
        type="button"
        onClick={onRemove}
        disabled={disabled}
        className="text-muted hover:bg-danger-soft hover:text-danger flex size-8 items-center justify-center rounded-lg"
        aria-label={`Remove ${sectionLabel(id)}`}
      >
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}

interface SectionPickerProps {
  value: string[];
  onChange: (next: string[]) => void;
  error?: string | undefined;
  disabled?: boolean;
}

/** Choose and order the sections recommended for a category (drag or keyboard to reorder). */
export function SectionPicker({ value, onChange, error, disabled }: SectionPickerProps) {
  const [showAll, setShowAll] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const available = useMemo(() => SECTION_TYPES.filter((s) => !value.includes(s.key)), [value]);
  const shown = showAll ? available : available.filter((s) => s.essential);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = value.indexOf(String(active.id));
    const to = value.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    onChange(arrayMove(value, from, to));
  };

  return (
    <fieldset className="space-y-3" aria-describedby={error ? 'sections-error' : undefined}>
      <legend className="text-ink-soft text-sm font-medium">Recommended sections</legend>
      <p className="text-muted text-sm">
        New invitations in this category start with these sections, in this order. Drag to reorder.
      </p>
      {value.length === 0 ? (
        <p className="border-line-strong text-muted rounded-xl border border-dashed px-4 py-5 text-center text-sm">
          No sections selected yet. Add some below.
        </p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={value} strategy={verticalListSortingStrategy}>
            <ol className="space-y-1.5" aria-label="Selected sections">
              {value.map((key, i) => (
                <SortableRow
                  key={key}
                  id={key}
                  index={i}
                  disabled={disabled}
                  onRemove={() => onChange(value.filter((k) => k !== key))}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
      {error ? (
        <p id="sections-error" role="alert" className="text-danger text-sm">
          {error}
        </p>
      ) : null}
      {available.length > 0 ? (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-muted text-xs font-semibold tracking-wide uppercase">Add a section</p>
            <button
              type="button"
              className="text-accent hover:text-accent-hover text-xs font-medium"
              onClick={() => setShowAll((s) => !s)}
            >
              {showAll ? 'Show essential only' : `Show all (${available.length})`}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {shown.map((s) => (
              <button
                key={s.key}
                type="button"
                disabled={disabled}
                onClick={() => onChange([...value, s.key])}
                className="border-line-strong bg-surface text-ink-soft hover:border-accent hover:text-accent inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium"
              >
                <Plus className="size-3" aria-hidden />
                {s.label}
              </button>
            ))}
            {shown.length === 0 ? (
              <p className="text-muted text-xs">All essential sections are already added.</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </fieldset>
  );
}
