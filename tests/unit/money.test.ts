import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { formatCash, parseCash, parseCount, parsePops } from '../../src/domain/money';

const ok = (value: number) => ({ kind: 'ok', value });

describe('parseCash', () => {
  it.each([
    ['250k', 250_000],
    ['1.5m', 1_500_000],
    ['250,000', 250_000],
    ['$1,234,567', 1_234_567],
    ['  86877 ', 86_877],
    ['1 234 567', 1_234_567],
    ['0', 0],
    ['2B', 2_000_000_000],
    ['.5k', 500],
    ['1.25k', 1250],
  ])('%s', (s, v) => expect(parseCash(s)).toEqual(ok(v)));

  it('treats blank as unset, not zero', () => expect(parseCash('  ')).toEqual({ kind: 'empty' }));

  it.each(['-2', '1.', '2.5', '1e309', '1,23', '12,3456', 'abc', '1.2345k', '1k5', '$', '--1'])(
    'rejects %s',
    (s) => {
      expect(parseCash(s).kind).toBe('error');
    },
  );
  it('rejects values beyond the safe range', () => {
    expect(parseCash('2000b').kind).toBe('error');
    expect(parsePops('9000b').kind).toBe('ok');
    expect(parsePops('20000b').kind).toBe('error');
  });
});

describe('parseCount', () => {
  it('accepts whole numbers only', () => {
    expect(parseCount('12')).toEqual(ok(12));
    expect(parseCount('2.5').kind).toBe('error');
    expect(parseCount('1k').kind).toBe('error');
  });
});

describe('round trip', () => {
  it('parses what it formats', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e12 }), (n) => {
        expect(parseCash(formatCash(n))).toEqual(ok(n));
      }),
      { seed: 2 },
    );
  });
});
