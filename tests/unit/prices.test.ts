import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { familyById } from '../../src/data';
import { difficultyPrice, priceTable, round5, towerCost, upgradeCost } from '../../src/domain/prices';
import { profile } from '../helpers';

const snapshot = JSON.parse(readFileSync('docs/handoff/data/prices-medium.json', 'utf8')).towers as {
  id: string;
  base: number;
  paragon_upgrade: number;
  upgrade_prices: number[][];
}[];
const reviewed = JSON.parse(readFileSync('scripts/data/reviewed-diffs.json', 'utf8')) as Record<
  string,
  string
>;

describe('Medium prices', () => {
  it('match the handoff community snapshot except reviewed differences', () => {
    const diffs: string[] = [];
    for (const row of snapshot) {
      const f = familyById(profile, row.id as never);
      if (f.base !== row.base) diffs.push(`${row.id} base`);
      if (f.paragonCost !== row.paragon_upgrade) diffs.push(`${row.id} paragon`);
      f.upgrades.forEach((lane, p) =>
        lane.forEach((u, t) => {
          if (u.cost !== row.upgrade_prices[p]![t])
            diffs.push(
              `${row.id} ${p + 1}-${t + 1} (${u.name}): snapshot ${row.upgrade_prices[p]![t]}, export ${u.cost}`,
            );
        }),
      );
    }
    expect(diffs.every((d) => d in reviewed)).toBe(true);
    expect(diffs).toEqual(['MonkeyAce 2-4 (Ground Zero): snapshot 18000, export 16000']);
  });
  it('include the v58.0 balance price changes (Bloons Wiki, official notes)', () => {
    const cost = (id: string, lane: number, tier: number) =>
      familyById(profile, id as never).upgrades[lane]![tier - 1]!.cost;
    expect(cost('MonkeyBuccaneer', 0, 2)).toBe(325); // Double Shot $425 -> $325
    expect(cost('MonkeyBuccaneer', 0, 3)).toBe(3450); // Destroyer $3350 -> $3450
    expect(cost('WizardMonkey', 2, 3)).toBe(1300); // Shimmer $1500 -> $1300
    expect(cost('SpikeFactory', 1, 4)).toBe(8000); // Spike Storm $7000 -> $8000
    expect(cost('SpikeFactory', 1, 5)).toBe(45000); // Carpet of Spikes $41,000 -> $45,000
  });
});

describe('difficulty pricing', () => {
  const dart = familyById(profile, 'DartMonkey');
  it('Paragon prices follow published values', () => {
    expect(priceTable(profile, dart, 'easy').paragon).toBe(127_500);
    expect(priceTable(profile, dart, 'medium').paragon).toBe(150_000);
    expect(priceTable(profile, dart, 'hard').paragon).toBe(162_000);
    expect(priceTable(profile, dart, 'impoppable').paragon).toBe(180_000);
    expect(priceTable(profile, dart, 'chimps').paragon).toBe(162_000);
  });
  it('rounds to the nearest $5 with residual 3 or more going up', () => {
    expect([round5(212), round5(213), round5(215), round5(217), round5(218)]).toEqual([
      210, 215, 215, 215, 220,
    ]);
  });
  it('Hard floors before rounding (both community sources agree)', () => {
    expect(difficultyPrice(35, profile.pricing.difficulties.hard)).toEqual({ lo: 35, hi: 35 }); // 37.8 -> 37 -> 35
    expect(difficultyPrice(315, profile.pricing.difficulties.hard)).toEqual({ lo: 340, hi: 340 });
  });
  it('Easy is an interval where the sources disagree', () => {
    const easy = profile.pricing.difficulties.easy;
    expect(difficultyPrice(250, easy)).toEqual({ lo: 210, hi: 215 }); // Wizard base
    expect(difficultyPrice(315, easy)).toEqual({ lo: 265, hi: 270 }); // Boomerang base
    expect(difficultyPrice(200, easy)).toEqual({ lo: 170, hi: 170 });
  });
  it('sums tower and upgrade costs', () => {
    const t = priceTable(profile, dart, 'medium');
    expect(towerCost(t, [0, 0, 0]).hi).toBe(200);
    expect(towerCost(t, [0, 4, 2]).hi).toBe(8430);
    expect(towerCost(t, [5, 0, 0]).hi + towerCost(t, [0, 5, 0]).hi + towerCost(t, [0, 0, 5]).hi).toBe(95_415);
    expect(upgradeCost(t, [4, 2, 0], [5, 2, 0]).hi).toBe(15_000);
    expect(() => upgradeCost(t, [0, 2, 0], [0, 1, 0])).toThrow();
  });
});
