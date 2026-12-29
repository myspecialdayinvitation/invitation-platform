/**
 * Guest codes: short, readable and unambiguous (no 0/O, 1/I/L). Mirrors
 * public.generate_guest_code() in the database. 31^8 ≈ 8.5e11 combinations,
 * and lookups are rate limited, so codes cannot be guessed in practice.
 */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 8;
export const CODE_PATTERN = /^[A-Z0-9]{4,16}$/;

export function generateGuestCode(
  length = CODE_LENGTH,
  random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n)),
): string {
  // rejection sampling keeps the distribution uniform (256 is not a multiple of 31)
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let out = '';
  while (out.length < length) {
    for (const b of random(length * 2)) {
      if (b < limit) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
      if (out.length === length) break;
    }
  }
  return out;
}

/** Normalises user input ("ab cd-23" -> "ABCD23"). */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidCode(code: string): boolean {
  return CODE_PATTERN.test(code);
}

/** Generates `count` codes unique among themselves and `taken`. */
export function uniqueCodes(
  count: number,
  taken: Iterable<string> = [],
  gen = () => generateGuestCode(),
): string[] {
  const used = new Set(taken);
  const out: string[] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 50) {
    const c = gen();
    if (!used.has(c)) {
      used.add(c);
      out.push(c);
    }
  }
  if (out.length < count) throw new Error('Could not generate unique codes');
  return out;
}

/** Personal invitation link for a guest. */
export function guestLink(publicUrl: string, code: string): string {
  return `${publicUrl}?g=${encodeURIComponent(code)}`;
}
