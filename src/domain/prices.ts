import type { Difficulty, DifficultyRule, FamilyData, Profile } from '../data/profile';
import { canUpgrade, type Path } from './paths';

/** A price that may be uncertain by rounding rule. lo === hi when certain. */
export interface Range {
  lo: number;
  hi: number;
}

export const exact = (n: number): Range => ({ lo: n, hi: n });
export const addRange = (a: Range, b: Range): Range => ({ lo: a.lo + b.lo, hi: a.hi + b.hi });
export const scaleRange = (a: Range, k: number): Range => ({ lo: a.lo * k, hi: a.hi * k });
export const ZERO: Range = exact(0);

/** Nearest $5 for an integer; a residual of 3 or 4 rounds up (no half case on integers). */
export function round5(v: number): number {
  const r = v % 5;
  return r >= 3 ? v - r + 5 : v - r;
}

/** Per-purchase price at a difficulty. Integer arithmetic only. */
export function difficultyPrice(cost: number, rule: DifficultyRule): Range {
  const product = cost * rule.percent;
  const floor = Math.floor(product / 100);
  const lo = round5(floor);
  if (!rule.interval) return { lo, hi: lo };
  const ceil = Math.ceil(product / 100);
  return { lo, hi: round5(ceil) };
}

export interface PriceTable {
  familyId: FamilyData['id'];
  difficulty: Difficulty;
  base: Range;
  /** [lane][tier-1] */
  upgrades: Range[][];
  /** Paragon price at this difficulty; validated to be exact. */
  paragon: number;
  totem: Range;
}

const cache = new Map<string, PriceTable>();

export function priceTable(profile: Profile, family: FamilyData, difficulty: Difficulty): PriceTable {
  const key = `${profile.id}|${family.id}|${difficulty}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const rule = profile.pricing.difficulties[difficulty];
  const table: PriceTable = {
    familyId: family.id,
    difficulty,
    base: difficultyPrice(family.base, rule),
    upgrades: family.upgrades.map((lane) => lane.map((u) => difficultyPrice(u.cost, rule))),
    paragon: (family.paragonCost * rule.percent) / 100,
    totem: difficultyPrice(profile.totemShop.cost, rule),
  };
  cache.set(key, table);
  return table;
}

/** Cost of buying the listed tiers on top of `from` (exclusive) up to `to` (inclusive). */
export function upgradeCost(t: PriceTable, from: Path, to: Path): Range {
  if (!canUpgrade(from, to)) throw new Error('Cannot downgrade a tower');
  let lo = 0;
  let hi = 0;
  for (let lane = 0; lane < 3; lane++) {
    for (let tier = from[lane]!; tier < to[lane]!; tier++) {
      const r = t.upgrades[lane]![tier]!;
      lo += r.lo;
      hi += r.hi;
    }
  }
  return { lo, hi };
}

export const towerCost = (t: PriceTable, p: Path): Range => addRange(t.base, upgradeCost(t, [0, 0, 0], p));

/** True when any price on this table is uncertain. */
export const hasIntervals = (t: PriceTable): boolean =>
  t.base.lo !== t.base.hi || t.upgrades.some((l) => l.some((r) => r.lo !== r.hi));
