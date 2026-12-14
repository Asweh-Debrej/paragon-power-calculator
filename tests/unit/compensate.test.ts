import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { FAMILY_IDS, type FamilyId } from '../../src/data';
import { checkPlan, compensateSlider, type Recipe } from '../../src/domain/recipe';
import { sliderMax } from '../../src/domain/setup';
import { priceTable } from '../../src/domain/prices';
import { editRecipe, sliderOf } from '../../src/app/draft';
import { solve, type SolveRequest } from '../../src/solver/search';
import { DART, game, group, profile, setup, threeT5s } from '../helpers';

const LIMITS = { extraPops: 0, maxNewTowers: null, bans: [] as string[] };

function cheapestAt(target: number, over: Partial<SolveRequest> = {}) {
  const req: SolveRequest = {
    familyId: DART,
    setup: setup({ towers: threeT5s() }),
    game: game(),
    target,
    limits: LIMITS,
    ...over,
  };
  const r = solve(profile, req);
  if (r.outcome.kind !== 'routes') throw new Error(`no route: ${r.outcome.kind}`);
  return { req, route: r.outcome.cheapest, easy: r.outcome.easy };
}

const run = (req: SolveRequest, recipe: Recipe, target: number) =>
  compensateSlider(profile, req.familyId, req.setup, req.game, recipe, req.limits, target);

describe('compensateSlider', () => {
  it('leaves a solver route unchanged: its slider is already the minimum', () => {
    const { req, route } = cheapestAt(20);
    const c = run(req, route.recipe, 20);
    expect(sliderOf(c.recipe)).toBe(route.slider);
    expect(c.check.problems).toEqual([]);
    expect(c.check.cost.total.hi).toBe(route.cashHi);
  });

  it('matches the solver slider on routes across families and targets', () => {
    fc.assert(
      fc.property(fc.constantFrom<FamilyId>(...FAMILY_IDS), fc.integer({ min: 1, max: 45 }), (f, target) => {
        const req: SolveRequest = {
          familyId: f,
          setup: setup({ towers: threeT5s(), pops: 300_000 }),
          game: game(),
          target,
          limits: LIMITS,
        };
        const r = solve(profile, req);
        if (r.outcome.kind !== 'routes') return;
        for (const route of [r.outcome.easy, r.outcome.cheapest]) {
          const c = run(req, route.recipe, target);
          expect(sliderOf(c.recipe)).toBe(route.slider);
          expect(c.check.range.low.degree).toBeGreaterThanOrEqual(target);
        }
      }),
      { numRuns: 40 },
    );
  });

  it('dropping sacrifices raises the slider by the least amount that keeps the degree', () => {
    const { req, route } = cheapestAt(20);
    const i = route.recipe.actions.findIndex((a) => a.kind === 'buy' && a.role === 'sacrifice');
    expect(i).toBeGreaterThanOrEqual(0);
    const edited = editRecipe(route.recipe, { kind: 'remove', index: i });
    const c = run(req, edited, 20);
    expect(c.check.problems).toEqual([]);
    expect(c.check.range.low.degree).toBeGreaterThanOrEqual(20);
    const s = sliderOf(c.recipe);
    expect(s).toBeGreaterThan(route.slider);
    // One step less no longer reaches the target, so it is the minimum.
    const less: Recipe = {
      actions: [...edited.actions, { kind: 'slider', amount: s - profile.slider.step }],
    };
    const check = checkPlan(profile, DART, req.setup, req.game, less, req.limits, 20);
    expect(check.range.low.degree).toBeLessThan(20);
  });

  it('within a budget it never spends past the cash, and reports the shortfall', () => {
    const { route } = cheapestAt(20);
    const budget = route.cashHi - 5_000;
    const req: SolveRequest = {
      familyId: DART,
      setup: setup({ towers: threeT5s() }),
      game: game({ budget }),
      target: 20,
      limits: LIMITS,
    };
    const i = route.recipe.actions.findIndex((a) => a.kind === 'buy' && a.role === 'sacrifice');
    const c = run(req, editRecipe(route.recipe, { kind: 'remove', index: i }), 20);
    expect(c.check.cost.total.hi).toBeLessThanOrEqual(budget);
    expect(c.check.problems).toContain('target not reached');
    expect(c.cashShort).toBeGreaterThan(0);
    expect(c.sliderNeeded).not.toBeNull();
    // The shortfall is exact: that much more cash buys exactly the needed slider.
    expect(c.check.cost.total.hi - sliderOf(c.recipe) + c.sliderNeeded!).toBe(budget + c.cashShort);
  });

  it('reports power still missing when even the maximum slider cannot reach the target', () => {
    const req: SolveRequest = {
      familyId: DART,
      setup: setup({ towers: threeT5s() }),
      game: game(),
      target: 90,
      limits: LIMITS,
    };
    const c = run(req, { actions: [] }, 90);
    const table = priceTable(
      profile,
      profile.families.find((f) => f.id === DART)!,
      'medium',
    );
    expect(c.sliderNeeded).toBeNull();
    expect(c.powerShort).toBeGreaterThan(0);
    expect(sliderOf(c.recipe)).toBeLessThanOrEqual(sliderMax(profile, table.paragon));
    expect(c.check.problems).toContain('target not reached');
  });
});

describe('checkPlan bans', () => {
  it('rejects buying a banned tier but not keeping one that is owned', () => {
    const s = setup({ towers: [...threeT5s(), group([0, 2, 3])] });
    const limits = { extraPops: 0, maxNewTowers: null, bans: ['2-3'] };
    const buy: Recipe = { actions: [{ kind: 'buy', path: [0, 2, 3], count: 1, role: 'sacrifice' }] };
    expect(checkPlan(profile, DART, s, game(), buy, limits, null).problems).toContain('banned upgrade');
    const owned = s.towers[3]!;
    const up: Recipe = {
      actions: [
        { kind: 'upgrade', groupId: owned.id, from: [0, 2, 3], to: [0, 2, 4], count: 1, role: 'sacrifice' },
      ],
    };
    expect(checkPlan(profile, DART, s, game(), up, limits, null).problems).not.toContain('banned upgrade');
    const banned4 = { ...limits, bans: ['2-4'] };
    expect(checkPlan(profile, DART, s, game(), up, banned4, null).problems).toContain('banned upgrade');
  });

  it('solver routes never buy a banned tier', () => {
    const { route } = cheapestAt(25, { limits: { ...LIMITS, bans: ['1-4', '0-4'] } });
    const r = checkPlan(
      profile,
      DART,
      setup({ towers: threeT5s() }),
      game(),
      route.recipe,
      { ...LIMITS, bans: ['1-4', '0-4'] },
      25,
    );
    expect(r.problems).toEqual([]);
  });
});
