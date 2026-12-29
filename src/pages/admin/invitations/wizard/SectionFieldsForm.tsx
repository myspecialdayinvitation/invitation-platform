import { useId } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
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

type Values = Record<string, unknown>;

function ScalarInput({
  spec,
  value,
  onChange,
  idPrefix,
}: {
  spec: ScalarFieldSpec;
  value: unknown;
  onChange: (v: unknown) => void;
  idPrefix: string;
}) {
  const id = `${idPrefix}-${spec.key}`;
  switch (spec.kind) {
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
    case 'url':
    case 'image': {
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
          {spec.kind === 'image' && v && !bad ? (
            <img
              src={v}
              alt=""
              className="border-line mt-7 size-11 shrink-0 rounded-lg border object-cover"
              loading="lazy"
            />
          ) : null}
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
  const update = (i: number, patch: Values) =>
    onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  return (
    <fieldset className="space-y-3">
      <legend className="text-ink-soft mb-1 text-sm font-medium">
        {spec.label}{' '}
        <span className="text-muted font-normal">
          ({items.length}/{spec.max})
        </span>
      </legend>
      {items.length === 0 ? <p className="text-muted text-sm">Nothing added yet.</p> : null}
      <ol className="space-y-3">
        {items.map((item, i) => (
          <li key={i} className="border-line bg-canvas/50 rounded-xl border p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-muted text-xs font-semibold tracking-wide uppercase">
                {spec.itemLabel} {i + 1}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  className="text-muted hover:bg-sunken rounded-lg p-1.5 disabled:opacity-40"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label={`Move ${spec.itemLabel} ${i + 1} up`}
                >
                  <ArrowUp className="size-4" />
                </button>
                <button
                  type="button"
                  className="text-muted hover:bg-sunken rounded-lg p-1.5 disabled:opacity-40"
                  onClick={() => move(i, 1)}
                  disabled={i === items.length - 1}
                  aria-label={`Move ${spec.itemLabel} ${i + 1} down`}
                >
                  <ArrowDown className="size-4" />
                </button>
                <button
                  type="button"
                  className="text-muted hover:bg-danger-soft hover:text-danger rounded-lg p-1.5"
                  onClick={() => onChange(items.filter((_, j) => j !== i))}
                  aria-label={`Remove ${spec.itemLabel} ${i + 1}`}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {spec.fields.map((f) => (
                <div
                  key={f.key}
                  className={f.kind === 'textarea' || f.kind === 'image' ? 'sm:col-span-2' : undefined}
                >
                  <ScalarInput
                    spec={f}
                    value={item[f.key]}
                    idPrefix={`${idPrefix}-${spec.key}-${i}`}
                    onChange={(v) => update(i, { [f.key]: v })}
                  />
                </div>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <Button
        variant="secondary"
        size="sm"
        icon={<Plus className="size-3.5" />}
        disabled={items.length >= spec.max}
        onClick={() => onChange([...items, emptyListItem(spec)])}
      >
        Add {spec.itemLabel.toLowerCase()}
      </Button>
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
            idPrefix={idPrefix}
            onChange={(v) => onChange({ ...values, [f.key]: v })}
          />
        ),
      )}
    </div>
  );
}
