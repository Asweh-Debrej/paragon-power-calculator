import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { degreeFor, evaluate, evaluateRange, HIGH, LOW, type PowerInput } from '../../src/domain/power';
import { exact } from '../../src/domain/prices';
import { profile } from '../helpers';

const csv = readFileSync('docs/handoff/tests/degree-boundaries.csv', 'utf8').trim().split(/\r?\n/).slice(1);
const models = JSON.parse(readFileSync('docs/handoff/tests/model-cases.json', 'utf8')).cases as {
  name: string;
  inputs: Record<string, number>;
  expected: Record<string, number>;
}[];

const toInput = (x: Record<string, number>): PowerInput => ({
  priceBasis: x.paragonPriceBasis!,
  pops: x.eligibleDamage!,
  income: x.eligibleIncome!,
  ordinaryCash: exact(x.eligiblePaidCash!),
  extraT5Cash: exact(0),
  extraT5: x.extraTier5!,
  slider: x.finalSlider!,
  totems: x.totems!,
});

describe('degree thresholds (handoff degree-boundaries.csv)', () => {
  it('has 200 rows', () => expect(csv).toHaveLength(200));
  it.each(csv.map((l: string) => l.split(',').map(Number) as [number, number]))(
    'power %i is degree %i',
    (power: number, deg: number) => {
      expect(degreeFor(profile, power)).toBe(deg);
    },
  );
  it('matches the handoff threshold table exactly', () => {
    const handoff = JSON.parse(readFileSync('docs/handoff/data/degree-profile.json', 'utf8'));
    expect(profile.rules.thresholds).toEqual(handoff.powerDegreeRequirements);
  });
});

describe('candidate model (handoff model-cases.json), low mode', () => {
  it('has 18 cases', () => expect(models).toHaveLength(18));
  it.each(models.map((m) => [m.name, m] as const))('%s', (_, m) => {
    const r = evaluate(profile, toInput(m.inputs), LOW);
    expect({
      damagePower: r.damage.capped,
      cashPower: r.cash.capped,
      extraT5Power: r.extraT5.capped,
      totemPower: r.totems.capped,
      effectivePower: r.total,
      degree: r.degree,
    }).toEqual(m.expected);
  });
});

describe('ranges', () => {
  const base: PowerInput = {
    priceBasis: 150000,
    pops: 0,
    income: 0,
    ordinaryCash: exact(0),
    extraT5Cash: exact(0),
    extraT5: 0,
    slider: 0,
    totems: 0,
  };
  it('agree when nothing is uncertain', () => {
    const r = evaluateRange(profile, { ...base, slider: 86877 });
    expect(r.low.degree).toBe(20);
    expect(r.high.degree).toBe(20);
    expect(r.factors).toEqual([]);
  });
  it('attribute a split caused by rounding', () => {
    // 1999.99 damage power + 0.53 cash power: low floors each to 1999, high sums to 2000.
    const r = evaluateRange(profile, { ...base, pops: 359_999, ordinaryCash: exact(4) });
    expect(r.low.degree).toBe(1);
    expect(r.high.degree).toBe(2);
    expect(r.factors).toEqual(['rounding']);
  });
  it('attribute a split caused by extra-T5 cash', () => {
    const r = evaluateRange(profile, {
      ...base,
      extraT5: 1,
      extraT5Cash: exact(17660),
      ordinaryCash: exact(0),
    });
    expect(r.low.total).toBe(6000);
    expect(r.high.total).toBe(6000 + Math.floor((20000 * 17660) / 150000));
    expect(r.factors).toEqual(['extraT5Cash']);
  });
  it('rejects unsafe values instead of losing precision', () => {
    expect(() => evaluate(profile, { ...base, pops: 2 ** 60 })).toThrow(RangeError);
    expect(() => evaluate(profile, { ...base, priceBasis: 0 })).toThrow(RangeError);
  });
  it('caps each category and the total, keeping raw values', () => {
    const r = evaluate(profile, { ...base, pops: 30_000_000, slider: 900_000, extraT5: 12, totems: 3 }, HIGH);
    expect(r.damage.capped).toBe(125000);
    expect(r.damage.raw).toBe(166666);
    expect(r.cash.capped).toBe(80000);
    expect(r.extraT5.capped).toBe(50000);
    expect(r.total).toBe(200000);
    expect(r.degree).toBe(100);
  });
});
