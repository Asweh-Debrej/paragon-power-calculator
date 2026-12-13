/** Parsing and formatting for cash and counts. Integers only; no silent coercion. */

export type Parsed = { kind: 'empty' } | { kind: 'ok'; value: number } | { kind: 'error'; message: string };

export const MAX_CASH = 1e12;
export const MAX_POPS = 1e13;
export const MAX_COUNT = 10_000;

const SUFFIX: Record<string, bigint> = { '': 1n, k: 1_000n, m: 1_000_000n, b: 1_000_000_000n };

export interface ParseOptions {
  /** Largest accepted value. */
  max: number;
  /** Allow k/m/b suffixes and decimals with a suffix. */
  suffixes?: boolean;
  /** Field noun for messages, e.g. "cash". */
  noun?: string;
}

/**
 * Accepts `250k`, `1.5m`, `$1,234,567`, `1 234 567` and pasted whitespace.
 * Rejects negatives, fractions, exponents and malformed grouping with a short message.
 */
export function parseAmount(input: string, { max, suffixes = true }: ParseOptions): Parsed {
  const trimmed = input.trim();
  if (trimmed === '') return { kind: 'empty' };
  let s = trimmed.toLowerCase().replace(/^\$\s*/, '');
  if (s === '') return { kind: 'error', message: 'Not a number' };
  if (s.startsWith('-')) return { kind: 'error', message: 'Must be 0 or more' };
  s = s.replace(/[\s\u00a0_]/g, '');
  const m = /^(\d[\d,]*)?(?:\.(\d*))?([kmb]?)$/.exec(s);
  if (!m || (m[1] === undefined && m[2] === undefined)) {
    if (/e/.test(s)) return { kind: 'error', message: 'Use digits, or k / m / b' };
    return { kind: 'error', message: 'Not a number' };
  }
  const [, intRaw = '', frac, suffix = ''] = m;
  if (suffix && !suffixes) return { kind: 'error', message: 'Whole number only' };
  if (intRaw.includes(',') && !/^\d{1,3}(,\d{3})+$/.test(intRaw)) {
    return { kind: 'error', message: 'Check the comma grouping' };
  }
  if (frac === '') return { kind: 'error', message: 'Finish the number' };
  const intDigits = intRaw.replace(/,/g, '') || '0';
  const fracDigits = frac ?? '';
  if (fracDigits && !suffix) return { kind: 'error', message: 'Whole numbers only' };
  const scale = 10n ** BigInt(fracDigits.length);
  const scaled = BigInt(intDigits + fracDigits) * SUFFIX[suffix]!;
  if (scaled % scale !== 0n) return { kind: 'error', message: 'Whole numbers only' };
  const value = scaled / scale;
  if (value > BigInt(max)) return { kind: 'error', message: `Too large (max ${formatNumber(max)})` };
  return { kind: 'ok', value: Number(value) };
}

export const parseCash = (s: string) => parseAmount(s, { max: MAX_CASH });
export const parsePops = (s: string) => parseAmount(s, { max: MAX_POPS });
export const parseCount = (s: string, max = MAX_COUNT) => parseAmount(s, { max, suffixes: false });

const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export const formatNumber = (n: number): string => grouped.format(n);
export const formatCash = (n: number): string =>
  n < 0 ? `-$${grouped.format(-n)}` : `$${grouped.format(n)}`;

/** Short form for tight spaces: 1.5m, 250k. Exact below 10,000. */
export function formatShort(n: number): string {
  const abs = Math.abs(n);
  const fmt = (v: number, s: string) => `${Number(v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0))}${s}`;
  if (abs >= 1e9) return fmt(n / 1e9, 'b');
  if (abs >= 1e6) return fmt(n / 1e6, 'm');
  if (abs >= 1e4) return fmt(n / 1e3, 'k');
  return grouped.format(n);
}
