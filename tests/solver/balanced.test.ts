import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { FAMILY_IDS, type FamilyId } from '../../src/data';
import { ORDINARY_PATHS, pathKey } from '../../src/domain/paths';
import { priceTable, towerCost } from '../../src/domain/prices';
import { checkPlan } from '../../src/domain/recipe';
import { solve, type SolveRequest } from '../../src/solver/search';
import { DART, game, group, profile, setup, threeT5s } from '../helpers';

const family = fc.constantFrom<FamilyId>(...FAMILY_IDS);
const difficulty = fc.constantFrom('medium', 'hard', 'impoppable', 'chimps') as fc.Arbitrary<'medium'>;

function req(f: FamilyId, over: Partial<SolveRequest> = {}): SolveRequest {
  return {
    familyId: f,
    setup: setup({ towers: [...threeT5s(), group([0, 2, 3], 2)], pops: 500_000 }),
    game: game(),
    target: null,
    limits: { extraPops: 0, maxNewTowers: null, bans: [] },
    ...over,
  };
}

const sacrificePaths = (r: { recipe: { actions: { kind: string; role?: string; path?: unknown }[] } }) =>
  new Set(
    r.recipe.actions
      .filter((a) => a.kind === 'buy' && a.role === 'sacrifice')
      .map((a) => pathKey(a.path as [number, number, number])),
  );

describe('balanced route', () => {
  it('places new sacrifices on one path, holds the degree, and costs at most one tower more than Cheapest', () => {
    fc.assert(
      fc.property(
        family,
        difficulty,
        fc.integer({ min: 2, max: 70 }),
        fc.option(fc.double({ min: 1.2, max: 6, noNaN: true }), { nil: null }),
        (f, d, target, k) => {
          const fam = profile.families.find((x) => x.id === f)!;
          const table = priceTable(profile, fam, d);
          const budget = k === null ? null : Math.round(table.paragon * k);
          const request = req(f, { game: game({ difficulty: d, budget }), target: budget ? null : target });
          const r = solve(profile, request);
          expect(r.rejected).toBe(0);
          if (r.outcome.kind !== 'routes') return;
          const { balanced, cheapest, degree } = r.outcome;
          if (!balanced) return;
          expect(sacrificePaths(balanced).size).toBeLessThanOrEqual(1);
          const check = checkPlan(
            profile,
            f,
            request.setup,
            request.game,
            balanced.recipe,
            request.limits,
            degree,
          );
          expect(check.problems).toEqual([]);
          expect(check.range.low.degree).toBeGreaterThanOrEqual(degree);
          expect(check.cost.total.hi).toBe(balanced.cashHi);
          if (budget !== null) expect(balanced.cashHi).toBeLessThanOrEqual(budget);
          expect(balanced.cashHi).toBeGreaterThanOrEqual(cheapest.cashHi);
          const priciest = Math.max(...ORDINARY_PATHS.map((p) => towerCost(table, p).hi));
          expect(balanced.cashHi - cheapest.cashHi).toBeLessThanOrEqual(priciest);
        },
      ),
      { seed: 23, numRuns: 30 },
    );
  }, 180_000);

  it('is Cheapest itself when Cheapest already uses one path', () => {
    const r = solve(profile, req(DART, { target: 20 }));
    if (r.outcome.kind !== 'routes') throw new Error('expected routes');
    const { cheapest, balanced } = r.outcome;
    if (sacrificePaths(cheapest).size <= 1) expect(balanced?.key).toBe(cheapest.key);
    else expect(sacrificePaths(balanced!).size).toBe(1);
  });
});
