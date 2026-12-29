import { describe, expect, it } from 'vitest';
import {
  CODE_ALPHABET,
  generateGuestCode,
  guestLink,
  isValidCode,
  normalizeCode,
  uniqueCodes,
} from './codes';
import { guessMapping, guestKey, mapRows, parseCsv, safeCell, toCsv, SAMPLE_CSV } from './csv';

describe('guest codes', () => {
  it('uses only unambiguous characters', () => {
    for (let i = 0; i < 200; i++) {
      const c = generateGuestCode();
      expect(c).toHaveLength(8);
      expect(c).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]+$/);
      expect(isValidCode(c)).toBe(true);
    }
    expect(CODE_ALPHABET).not.toMatch(/[01ILO]/);
  });
  it('rejects bytes >= 248 (uniform distribution)', () => {
    const seq = [255, 250, 248, 0, 1, 2, 3, 4, 5, 6, 7];
    const c = generateGuestCode(
      8,
      (n) => new Uint8Array(Array.from({ length: n }, (_, i) => seq[i % seq.length]!)),
    );
    expect(c.startsWith('ABCDEFGH')).toBe(true);
  });
  it('normalises input and builds links', () => {
    expect(normalizeCode(' ab-cd 23 ')).toBe('ABCD23');
    expect(guestLink('https://x.test/invite/a', 'AB CD')).toBe('https://x.test/invite/a?g=AB%20CD');
  });
  it('generates unique batches', () => {
    let n = 0;
    const gen = () => ['AAAA2222', 'AAAA2222', 'BBBB3333', 'CCCC4444'][n++ % 4]!;
    expect(uniqueCodes(2, ['BBBB3333'], gen)).toEqual(['AAAA2222', 'CCCC4444']);
    expect(() => uniqueCodes(5, [], () => 'SAME2222')).toThrow();
  });
});

describe('CSV parsing & mapping', () => {
  it('parses with BOM, trims headers and skips empty lines', () => {
    const r = parseCsv('\uFEFF Name ,Email\r\nAna,ana@x.com\r\n\r\nBen,\r\n');
    expect(r.headers).toEqual(['Name', 'Email']);
    expect(r.rows).toHaveLength(2);
  });
  it('round-trips the template', () => {
    const r = parseCsv(SAMPLE_CSV);
    expect(r.rows[0]?.Name).toBe('Maria Santos');
  });
  it('guesses mappings from common headers', () => {
    const m = guessMapping([
      'Full Name',
      'E-mail',
      'Mobile Number',
      'Pax',
      'Plus One',
      'Table No',
      'Family',
      'Remarks',
    ]);
    expect(m).toMatchObject({
      name: 'Full Name',
      email: 'E-mail',
      phone: 'Mobile Number',
      allowed_seats: 'Pax',
      plus_one_allowed: 'Plus One',
      table_name: 'Table No',
      group_name: 'Family',
      notes: 'Remarks',
    });
  });
  it('validates rows and reports errors per row', () => {
    const rows: Record<string, string>[] = [
      { N: 'Ana', E: 'ana@x.com', S: '2', P: 'yes' },
      { N: '', E: '', S: '', P: '' },
      { N: 'Bad', E: 'not-an-email', S: '99', P: 'maybe' },
      { N: 'Code', E: '', S: '', P: '', C: 'ab-cd' },
    ];
    const r = mapRows(rows, { name: 'N', email: 'E', allowed_seats: 'S', plus_one_allowed: 'P', code: 'C' });
    expect(r[0]!.row).toMatchObject({ name: 'Ana', allowed_seats: 2, plus_one_allowed: true });
    expect(r[1]!.errors).toContain('Name is missing');
    expect(r[1]!.line).toBe(3);
    expect(r[2]!.errors).toHaveLength(3);
    expect(r[3]!.row?.code).toBe('ABCD');
  });
  it('detects duplicates within the file and against existing guests', () => {
    const rows = [
      { N: 'Ana', E: 'ANA@x.com' },
      { N: 'Ana Two', E: 'ana@x.com' },
      { N: 'Ben', E: '' },
      { N: 'ben', E: '' },
      { N: 'Carl', E: 'carl@x.com' },
    ];
    const r = mapRows(rows, { name: 'N', email: 'E' }, [
      { name: 'Carl', email: 'carl@x.com', phone: null, code: 'X1X1' },
    ]);
    expect(r[1]!.duplicateOf).toBe('row 2');
    expect(r[3]!.duplicateOf).toBe('row 4');
    expect(r[4]!.duplicateOf).toMatch(/existing guest/);
    expect(r.filter((x) => x.row && !x.duplicateOf)).toHaveLength(2);
  });
  it('rejects codes already used', () => {
    const r = mapRows([{ N: 'A', C: 'TAKEN1' }], { name: 'N', code: 'C' }, [
      { name: 'Z', email: null, phone: null, code: 'TAKEN1' },
    ]);
    expect(r[0]!.errors[0]).toMatch(/already used/);
  });
  it('builds duplicate keys from email, then phone, then name', () => {
    expect(guestKey({ name: 'A', email: ' X@Y.com ' })).toBe('e:x@y.com');
    expect(guestKey({ name: 'A', phone: '+63 917-123-4567' })).toBe('p:639171234567');
    expect(guestKey({ name: '  Ana   Cruz ' })).toBe('n:ana cruz');
  });
});

describe('CSV export', () => {
  it('quotes and neutralises formulas (CSV injection)', () => {
    const csv = toCsv(
      ['a', 'b'],
      [
        ['=HYPERLINK("x")', 'he said "hi", ok'],
        ['+63 917 123 4567', '@SUM(A1)'],
      ],
    );
    expect(csv).toBe(`a,b\r\n"'=HYPERLINK(""x"")","he said ""hi"", ok"\r\n+63 917 123 4567,'@SUM(A1)`);
    expect(safeCell(null)).toBe('');
    expect(safeCell(-5)).toBe('-5');
  });
});
