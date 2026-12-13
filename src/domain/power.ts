import type { Profile } from '../data/profile';
import type { Range } from './prices';

/**
 * Paragon power and degree, v57 rules.
 *
 * Unverified mechanics are evaluated as a range:
 * - low:  floor each category, exclude cash paid for extra T5s, lower Easy prices.
 * - high: exact sum floored once, include extra-T5 cash, higher Easy prices.
 * Recommendations must reach their target under `low`.
 */
export interface PowerInput {
  /** Paragon price basis C at the current difficulty. */
  priceBasis: number;
  pops: number;
  income: number;
  /** Paid cash of ordinary (non-T5) sacrifices. */
  ordinaryCash: Range;
  /** Paid cash of T5s beyond the three required ones. Counted only in `high`. */
  extraT5Cash: Range;
  extraT5: number;
  slider: number;
  totems: number;
}

export interface Assumptions {
  exactSum: boolean;
  cashBound: 'lo' | 'hi';
  extraT5Cash: boolean;
}

export const LOW: Assumptions = { exactSum: false, cashBound: 'lo', extraT5Cash: false };
export const HIGH: Assumptions = { exactSum: true, cashBound: 'hi', extraT5Cash: true };

export interface Category {
  /** Uncapped power (floored for display). */
  raw: number;
  capped: number;
  cap: number | null;
}

export interface PowerResult {
  damage: Category;
  cash: Category;
  extraT5: Category;
  totems: Category;
  /** Sum of capped categories before the overall cap. */
  sum: number;
  total: number;
  degree: number;
}

/** Slider markup 1.05 = 21/20, validated in the profile. */
const MARKUP_NUM = 21;
const MARKUP_DEN = 20;

const floorDiv = (a: number, b: number): number => (a - (a % b)) / b;

function assertSafe(...values: number[]) {
  for (const v of values) {
    if (!Number.isSafeInteger(v) || v < 0) throw new RangeError(`Unsafe or negative value: ${v}`);
  }
}

export function degreeFor(profile: Profile, power: number): number {
  const th = profile.rules.thresholds;
  let lo = 0;
  let hi = th.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (th[mid]! <= power) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

export const powerForDegree = (profile: Profile, degree: number): number =>
  profile.rules.thresholds[degree - 1]!;

export function evaluate(profile: Profile, input: PowerInput, a: Assumptions = LOW): PowerResult {
  const r = profile.rules;
  const C = input.priceBasis;
  if (!(C > 0) || !Number.isSafeInteger(C)) throw new RangeError('Paragon price must be a positive integer');
  const S = input.ordinaryCash[a.cashBound] + (a.extraT5Cash ? input.extraT5Cash[a.cashBound] : 0);
  const I = input.slider;
  const damageUnits = input.pops + r.cashEarnedContributionModifier * input.income;
  assertSafe(input.pops, input.income, S, I, input.extraT5, input.totems, damageUnits);

  // Damage: (D + 4G) / 180, cap 125,000.
  const damageCapUnits = r.maxPowerFromPops * r.popsOverX;
  const damageCapped = damageUnits >= damageCapUnits;
  const damageRaw = floorDiv(damageUnits, r.popsOverX);

  // Cash: 20000 * (S + I / 1.05) / C = 20000 * (21S + 20I) / (21C), cap 80,000.
  const cashUnits = MARKUP_NUM * S + MARKUP_DEN * I;
  const cashCapUnits = (r.maxPowerFromMoneySpent / r.moneySpentOverX) * MARKUP_NUM * C;
  const cashCapped = cashUnits >= cashCapUnits;
  // Uncapped raw for display only; computed safely via BigInt.
  const cashRaw = Number((BigInt(r.moneySpentOverX) * BigInt(cashUnits)) / BigInt(MARKUP_NUM * C));

  const extraRaw = r.tier5TowersMultByX * input.extraT5;
  const extra = Math.min(r.maxPowerFromTier5Count, extraRaw);
  const totems = r.totemPower * input.totems;

  let sum: number;
  let damage: number;
  let cash: number;
  if (!a.exactSum) {
    damage = damageCapped ? r.maxPowerFromPops : damageRaw;
    // Below the cap the numerator stays under 2^53: 20000 * 84C <= 1.7e6 * C.
    cash = cashCapped ? r.maxPowerFromMoneySpent : floorDiv(r.moneySpentOverX * cashUnits, MARKUP_NUM * C);
    sum = damage + cash + extra + totems;
  } else {
    // Exact rational sum, floored once. Denominator 180 * 21C.
    const den = BigInt(r.popsOverX) * BigInt(MARKUP_NUM * C);
    const dNum = damageCapped
      ? BigInt(r.maxPowerFromPops) * den
      : BigInt(damageUnits) * BigInt(MARKUP_NUM * C);
    const cNum = cashCapped
      ? BigInt(r.maxPowerFromMoneySpent) * den
      : BigInt(r.moneySpentOverX) * BigInt(cashUnits) * BigInt(r.popsOverX);
    const rest = BigInt(extra + totems) * den;
    sum = Number((dNum + cNum + rest) / den);
    damage = damageCapped ? r.maxPowerFromPops : damageRaw;
    cash = cashCapped ? r.maxPowerFromMoneySpent : Math.min(cashRaw, r.maxPowerFromMoneySpent);
  }
  const total = Math.min(r.maxInvestment, sum);
  return {
    damage: { raw: damageRaw, capped: damage, cap: r.maxPowerFromPops },
    cash: { raw: cashRaw, capped: cash, cap: r.maxPowerFromMoneySpent },
    extraT5: { raw: extraRaw, capped: extra, cap: r.maxPowerFromTier5Count },
    totems: { raw: totems, capped: totems, cap: null },
    sum,
    total,
    degree: degreeFor(profile, total),
  };
}

export type UncertainFactor = 'rounding' | 'extraT5Cash' | 'easyPrices';

export interface DegreeRange {
  low: PowerResult;
  high: PowerResult;
  /** Factors that individually change the degree; all contributors if none does alone. */
  factors: UncertainFactor[];
}

export function evaluateRange(profile: Profile, input: PowerInput): DegreeRange {
  const low = evaluate(profile, input, LOW);
  const high = evaluate(profile, input, HIGH);
  if (low.degree === high.degree) return { low, high, factors: [] };
  const variants: [UncertainFactor, Assumptions, boolean][] = [
    ['rounding', { ...LOW, exactSum: true }, true],
    ['extraT5Cash', { ...LOW, extraT5Cash: true }, input.extraT5Cash.hi > 0],
    ['easyPrices', { ...LOW, cashBound: 'hi' }, input.ordinaryCash.lo !== input.ordinaryCash.hi],
  ];
  const alone = variants.filter(([, a]) => evaluate(profile, input, a).degree !== low.degree).map(([f]) => f);
  const factors = alone.length ? alone : variants.filter(([, , present]) => present).map(([f]) => f);
  return { low, high, factors };
}
