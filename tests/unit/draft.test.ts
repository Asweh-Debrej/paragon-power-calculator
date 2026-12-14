import { describe, expect, it } from 'vitest';
import { editRecipe, lineLimits, placementsOf, sameLines, sliderOf } from '../../src/app/draft';
import { suggestions } from '../../src/app/suggest';
import type { Recipe } from '../../src/domain/recipe';
import type { PriceRow } from '../../src/solver/search';
import type { Route } from '../../src/solver/routes';
import { group } from '../helpers';

const owned = group([0, 2, 3], 3);
const recipe: Recipe = {
  actions: [
    { kind: 'buy', path: [5, 0, 0], count: 1, role: 'required' },
    { kind: 'upgrade', groupId: owned.id, from: [0, 2, 3], to: [0, 2, 4], count: 2, role: 'sacrifice' },
    { kind: 'buy', path: [2, 0, 4], count: 5, role: 'sacrifice' },
    { kind: 'buy', path: [0, 2, 4], count: 2, role: 'sacrifice' },
    { kind: 'totems', count: 1 },
    { kind: 'slider', amount: 1_000 },
  ],
};

describe('recipe drafts', () => {
  it('required lines are fixed; upgrades are capped by the towers owned; totems by stock', () => {
    const limits = recipe.actions.map((a) => lineLimits(a, [owned], 2));
    expect(limits[0]).toBeNull();
    expect(limits[1]).toEqual({ min: 1, max: 3, path: false, removable: true });
    expect(limits[2]).toEqual({ min: 1, max: null, path: true, removable: true });
    expect(limits[4]).toEqual({ min: 1, max: 2, path: false, removable: true });
    expect(limits[5]).toBeNull();
  });

  it('edits drop the slider, which is always recomputed', () => {
    const e = editRecipe(recipe, { kind: 'count', index: 2, count: 7 });
    expect(sliderOf(e)).toBe(0);
    expect(placementsOf(e)).toBe(1 + 7 + 2);
  });

  it('a path change merges with an identical line', () => {
    const e = editRecipe(recipe, { kind: 'path', index: 3, path: [2, 0, 4] });
    const buys = e.actions.filter((a) => a.kind === 'buy' && a.role === 'sacrifice');
    expect(buys).toEqual([{ kind: 'buy', path: [2, 0, 4], count: 7, role: 'sacrifice' }]);
  });

  it('ignores invalid edits and path changes on lines that are not new sacrifices', () => {
    expect(sameLines(editRecipe(recipe, { kind: 'count', index: 2, count: 0 }), recipe)).toBe(true);
    expect(sameLines(editRecipe(recipe, { kind: 'path', index: 0, path: [0, 0, 0] }), recipe)).toBe(true);
    expect(sameLines(editRecipe(recipe, { kind: 'count', index: 99, count: 2 }), recipe)).toBe(true);
  });

  it('removing a line keeps the rest in order', () => {
    const e = editRecipe(recipe, { kind: 'remove', index: 1 });
    expect(e.actions.map((a) => a.kind)).toEqual(['buy', 'buy', 'buy', 'totems']);
  });

  it('sameLines ignores the slider amount', () => {
    const other: Recipe = {
      actions: recipe.actions.map((a) => (a.kind === 'slider' ? { ...a, amount: 5 } : a)),
    };
    expect(sameLines(other, recipe)).toBe(true);
  });
});

const r = (cashHi: number, newTowers: number, key = `${cashHi}`): Route => ({
  recipe: { actions: [] },
  degree: 1,
  degreeHigh: 1,
  cashHi,
  cashLo: cashHi,
  newTowers,
  clicks: 0,
  extraPops: 0,
  totems: 0,
  slider: 0,
  key,
});
const row = (degree: number, cash: number | null): PriceRow => ({
  degree,
  easy: cash === null ? null : r(cash + 1_000, 3),
  cheapest: cash === null ? null : r(cash, 9),
  popsNeeded: cash === null ? 1_000_000 : null,
});

describe('starting-point suggestions', () => {
  it('offers the cheapest Paragon, the most cash can buy, and the closest middle', () => {
    const rows = [row(1, 200_000), row(10, 300_000), row(20, 420_000), row(30, 600_000), row(40, null)];
    const s = suggestions(rows);
    expect(s.map((x) => [x.kind, x.degree])).toEqual([
      ['first', 1],
      ['middle', 20],
      ['cash-max', 30],
    ]);
  });

  it('never invents a suggestion beyond what is reachable', () => {
    expect(suggestions([row(1, null)])).toEqual([]);
    expect(suggestions([row(1, 200_000), row(10, null)]).map((x) => x.kind)).toEqual(['first']);
    expect(suggestions([row(1, 200_000), row(10, 250_000)]).map((x) => x.kind)).toEqual([
      'first',
      'cash-max',
    ]);
  });
});
