import Papa from 'papaparse';
import { isValidCode, normalizeCode } from './codes';

/**
 * CSV import (PapaParse) with column mapping, per-row validation and
 * duplicate detection; CSV export that opens cleanly in Excel (UTF-8 BOM,
 * CRLF) and neutralises spreadsheet formulas (CSV injection).
 */
export type GuestField =
  | 'name'
  | 'email'
  | 'phone'
  | 'code'
  | 'allowed_seats'
  | 'plus_one_allowed'
  | 'table_name'
  | 'seat_label'
  | 'group_name'
  | 'notes';

export const GUEST_FIELDS: { key: GuestField; label: string; required?: boolean; aliases: string[] }[] = [
  {
    key: 'name',
    label: 'Name',
    required: true,
    aliases: ['name', 'full name', 'guest', 'guest name', 'pangalan'],
  },
  { key: 'email', label: 'Email', aliases: ['email', 'e-mail', 'email address'] },
  {
    key: 'phone',
    label: 'Mobile / phone',
    aliases: ['phone', 'mobile', 'mobile number', 'contact', 'cellphone', 'number'],
  },
  {
    key: 'allowed_seats',
    label: 'Allowed seats',
    aliases: ['seats', 'allowed seats', 'pax', 'party size', 'max guests'],
  },
  {
    key: 'plus_one_allowed',
    label: 'Plus-one allowed',
    aliases: ['plus one', 'plus-one', '+1', 'plus one allowed'],
  },
  { key: 'table_name', label: 'Table', aliases: ['table', 'table name', 'table no', 'table number'] },
  { key: 'seat_label', label: 'Seat', aliases: ['seat', 'seat no', 'seat number'] },
  { key: 'group_name', label: 'Group / family', aliases: ['group', 'family', 'household', 'party'] },
  { key: 'code', label: 'Guest code', aliases: ['code', 'guest code', 'invite code'] },
  { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'remarks', 'comments'] },
];

export type ColumnMapping = Partial<Record<GuestField, string>>;

export interface GuestImportRow {
  name: string;
  email: string | null;
  phone: string | null;
  code: string | null;
  allowed_seats: number;
  plus_one_allowed: boolean;
  table_name: string | null;
  seat_label: string | null;
  group_name: string | null;
  notes: string | null;
}

export interface RowResult {
  /** 1-based line number in the file (header = 1) */
  line: number;
  row: GuestImportRow | null;
  errors: string[];
  duplicateOf?: string;
}

export const MAX_IMPORT_ROWS = 2000;

export function parseCsv(text: string): {
  headers: string[];
  rows: Record<string, string>[];
  error?: string;
} {
  const r = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });
  const headers = (r.meta.fields ?? []).filter((h) => h !== '');
  const fatal = r.errors.find((e) => e.type === 'Delimiter' && headers.length <= 1 && r.data.length === 0);
  if (!headers.length) return { headers: [], rows: [], error: 'The file has no header row.' };
  if (r.data.length > MAX_IMPORT_ROWS)
    return { headers, rows: [], error: `Import up to ${MAX_IMPORT_ROWS} guests at a time.` };
  return { headers, rows: r.data, ...(fatal ? { error: 'Could not read this file as CSV.' } : {}) };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Best-guess mapping from file headers to guest fields. */
export function guessMapping(headers: string[]): ColumnMapping {
  const m: ColumnMapping = {};
  const used = new Set<string>();
  for (const f of GUEST_FIELDS) {
    const hit =
      headers.find((h) => !used.has(h) && f.aliases.some((a) => norm(a) === norm(h))) ??
      headers.find((h) => !used.has(h) && f.aliases.some((a) => a.length > 3 && norm(h).includes(norm(a))));
    if (hit) {
      m[f.key] = hit;
      used.add(hit);
    }
  }
  return m;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^[0-9+()\-\s.]{5,30}$/;
const TRUE = new Set(['yes', 'y', 'true', '1', 'oo', 'x', '✓']);
const FALSE = new Set(['no', 'n', 'false', '0', 'hindi', '']);

function cell(raw: Record<string, string>, header: string | undefined): string {
  if (!header) return '';
  return (
    String(raw[header] ?? '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
  );
}

export function guestKey(g: { name: string; email?: string | null; phone?: string | null }): string {
  const email = (g.email ?? '').trim().toLowerCase();
  if (email) return `e:${email}`;
  const phone = (g.phone ?? '').replace(/\D/g, '');
  if (phone.length >= 7) return `p:${phone}`;
  return `n:${g.name.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

/**
 * Validates mapped rows. Duplicates (same email, phone, or - without either -
 * same name) within the file or against `existing` guests are flagged, not
 * imported.
 */
export function mapRows(
  rows: Record<string, string>[],
  mapping: ColumnMapping,
  existing: { name: string; email: string | null; phone: string | null; code: string }[] = [],
): RowResult[] {
  const seen = new Map<string, string>();
  for (const g of existing) seen.set(guestKey(g), `existing guest “${g.name}”`);
  const existingCodes = new Set(existing.map((g) => g.code));
  const fileCodes = new Set<string>();

  return rows.map((raw, i) => {
    const line = i + 2;
    const errors: string[] = [];
    const name = cell(raw, mapping.name).slice(0, 200);
    if (!name) errors.push('Name is missing');
    const email = cell(raw, mapping.email).toLowerCase() || null;
    if (email && !EMAIL.test(email)) errors.push(`Invalid email “${email}”`);
    const phone = cell(raw, mapping.phone) || null;
    if (phone && !PHONE.test(phone)) errors.push(`Invalid phone “${phone}”`);
    const seatsRaw = cell(raw, mapping.allowed_seats);
    let allowed_seats = 1;
    if (seatsRaw) {
      const n = Number(seatsRaw);
      if (!Number.isInteger(n) || n < 1 || n > 50)
        errors.push(`Allowed seats must be 1-50 (got “${seatsRaw}”)`);
      else allowed_seats = n;
    }
    const plusRaw = cell(raw, mapping.plus_one_allowed).toLowerCase();
    let plus_one_allowed = false;
    if (TRUE.has(plusRaw)) plus_one_allowed = true;
    else if (!FALSE.has(plusRaw)) errors.push(`Plus-one must be yes/no (got “${plusRaw}”)`);
    const codeRaw = cell(raw, mapping.code);
    let code: string | null = null;
    if (codeRaw) {
      code = normalizeCode(codeRaw);
      if (!isValidCode(code)) errors.push(`Guest code must be 4-16 letters/digits (got “${codeRaw}”)`);
      else if (existingCodes.has(code) || fileCodes.has(code))
        errors.push(`Guest code ${code} is already used`);
      else fileCodes.add(code);
    }
    const text = (h: string | undefined, max: number) => cell(raw, h).slice(0, max) || null;
    const row: GuestImportRow = {
      name,
      email,
      phone,
      code,
      allowed_seats,
      plus_one_allowed,
      table_name: text(mapping.table_name, 80),
      seat_label: text(mapping.seat_label, 40),
      group_name: text(mapping.group_name, 120),
      notes: text(mapping.notes, 2000),
    };
    if (errors.length) return { line, row: null, errors };
    const key = guestKey(row);
    const dup = seen.get(key);
    if (dup) return { line, row, errors: [], duplicateOf: dup };
    seen.set(key, `row ${line}`);
    return { line, row, errors: [] };
  });
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------
/** Prevents spreadsheet formula execution when a cell starts with = + - @ etc. */
export function safeCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // plain numbers / phone numbers ("+63 917 …", "-5") are not formulas
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[0-9][0-9\s().-]*$/.test(s)) s = `'${s}`;
  return s;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const esc = (v: unknown) => {
    const s = safeCell(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
}

/** UTF-8 BOM so Excel detects the encoding (names with ñ, é…). */
export function csvBlob(csv: string): Blob {
  return new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const SAMPLE_CSV = toCsv(
  ['Name', 'Email', 'Mobile', 'Allowed seats', 'Plus one', 'Table', 'Group'],
  [
    ['Maria Santos', 'maria@example.com', '+63 917 123 4567', 2, 'no', 'Table 1', 'Santos family'],
    ['Jose Reyes', '', '0918 765 4321', 1, 'yes', 'Table 2', ''],
  ],
);
