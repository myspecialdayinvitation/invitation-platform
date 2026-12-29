import { z } from 'zod';

/**
 * Tiny declarative field language for section content. One spec drives:
 *   - the zod schema that validates `invitation_sections.content` (jsonb)
 *   - the generic editor form in the wizard (Step 4)
 * so validation and UI can never drift apart.
 */
interface Base {
  key: string;
  label: string;
  hint?: string;
}
export interface TextFieldSpec extends Base {
  kind: 'text';
  max?: number;
  placeholder?: string;
  default?: string;
}
export interface TextareaFieldSpec extends Base {
  kind: 'textarea';
  max?: number;
  rows?: number;
  placeholder?: string;
  default?: string;
}
export interface UrlFieldSpec extends Base {
  kind: 'url' | 'image';
  placeholder?: string;
}
export interface SelectFieldSpec extends Base {
  kind: 'select';
  options: readonly { value: string; label: string }[];
  default: string;
}
export interface BooleanFieldSpec extends Base {
  kind: 'boolean';
  default: boolean;
}
export interface NumberFieldSpec extends Base {
  kind: 'number';
  min: number;
  max: number;
  default: number;
}
export interface ColorFieldSpec extends Base {
  kind: 'color';
  default?: string;
}
export type ScalarFieldSpec =
  | TextFieldSpec
  | TextareaFieldSpec
  | UrlFieldSpec
  | SelectFieldSpec
  | BooleanFieldSpec
  | NumberFieldSpec
  | ColorFieldSpec;

export interface ListFieldSpec extends Base {
  kind: 'list';
  itemLabel: string;
  fields: readonly ScalarFieldSpec[];
  max: number;
}
export type FieldSpec = ScalarFieldSpec | ListFieldSpec;

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const HTTP_URL = /^https?:\/\/[^\s]+$/i;

const DEFAULT_TEXT_MAX = 200;
const DEFAULT_TEXTAREA_MAX = 4000;

function scalarSchema(f: ScalarFieldSpec): z.ZodType {
  switch (f.kind) {
    case 'text':
      return z
        .string()
        .trim()
        .max(f.max ?? DEFAULT_TEXT_MAX, `${f.label}: at most ${f.max ?? DEFAULT_TEXT_MAX} characters`)
        .default(f.default ?? '');
    case 'textarea':
      return z
        .string()
        .max(
          f.max ?? DEFAULT_TEXTAREA_MAX,
          `${f.label}: at most ${f.max ?? DEFAULT_TEXTAREA_MAX} characters`,
        )
        .default(f.default ?? '');
    case 'url':
    case 'image':
      return z
        .string()
        .trim()
        .max(2000)
        .refine((v) => v === '' || HTTP_URL.test(v), `${f.label}: enter a full link starting with https://`)
        .default('');
    case 'select': {
      const values = f.options.map((o) => o.value) as [string, ...string[]];
      return z.enum(values).catch(f.default as never).default(f.default as never);
    }
    case 'boolean':
      return z.boolean().default(f.default);
    case 'number':
      return z.number().min(f.min).max(f.max).catch(f.default).default(f.default);
    case 'color':
      return z
        .string()
        .refine((v) => v === '' || HEX_COLOR.test(v), `${f.label}: use a #RRGGBB color`)
        .default(f.default ?? '');
  }
}

export function fieldSchema(f: FieldSpec): z.ZodType {
  if (f.kind === 'list') {
    const item = z.object(Object.fromEntries(f.fields.map((sf) => [sf.key, scalarSchema(sf)])));
    return z.array(item).max(f.max, `${f.label}: at most ${f.max} items`).default([]);
  }
  return scalarSchema(f);
}

/** Builds the zod object schema for a section's content (unknown keys are stripped). */
export function buildContentSchema(fields: readonly FieldSpec[]) {
  return z.object(Object.fromEntries(fields.map((f) => [f.key, fieldSchema(f)])));
}

/** Empty item for a list field (used by "Add item" in the editor). */
export function emptyListItem(list: ListFieldSpec): Record<string, unknown> {
  return Object.fromEntries(
    list.fields.map((f) => [
      f.key,
      f.kind === 'boolean' || f.kind === 'number' || f.kind === 'select'
        ? f.default
        : 'default' in f && f.default !== undefined
          ? f.default
          : '',
    ]),
  );
}
