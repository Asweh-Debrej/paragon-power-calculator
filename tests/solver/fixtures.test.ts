import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pathKey } from '../../src/domain/paths';
import { solve, type Route, type SolveRequest } from '../../src/solver/search';
import { DART, game, profile, setup, threeT5s } from '../helpers';

const summary = (r: Route) => ({
  degree: r.degree,
  cashNeededNow: r.cashHi,
  newTowers: r.newTowers,
  slider: r.slider,
  paths: r.recipe.actions
    .flatMap((a) => (a.kind === 'buy' ? Array<string>(a.count).fill(pathKey(a.path)) : []))
    .sort(),
});

interface FixtureCase {
  id: string;
  target?: number;
  budget?: number;
  maxNewTowers: number;
  preference: 'easy' | 'cheapest' | 'highest';
  expected: ReturnType<typeof summary> | null;
}
const fixture = JSON.parse(readFileSync('docs/handoff/tests/solver-small.json', 'utf8')) as {
  common: { allowedNewPaths: string[] };
  cases: FixtureCase[];
};

describe('handoff solver-small.json', () => {
  it.each<[string, FixtureCase]>(fixture.cases.map((c) => [c.id, c]))('%s', (_id, c) => {
    const req: SolveRequest = {
      familyId: DART,
      setup: setup({ towers: threeT5s() }),
      game: game({ budget: c.budget ?? null }),
      target: c.target ?? null,
      limits: {
        extraPops: 0,
        maxNewTowers: c.maxNewTowers,
        bans: [],
        allowedPaths: fixture.common.allowedNewPaths,
      },
    };
    const res = solve(profile, req);
    expect(res.rejected).toBe(0);
    expect(res.status).toBe('complete');
    const o = res.outcome;
    if (c.expected === null) {
      expect(o.kind).not.toBe('routes');
      return;
    }
    expect(o.kind).toBe('routes');
    if (o.kind !== 'routes') return;
    const route = c.preference === 'easy' ? o.easy : o.cheapest;
    expect(summary(route)).toEqual(c.expected);
  });
});

describe('worked example from OPTIMIZER.md', () => {
  it('D20 from three owned T5s: slider $86,877, cheapest close to the $82,740 floor', () => {
    const res = solve(profile, {
      familyId: DART,
      setup: setup({ towers: threeT5s() }),
      game: game(),
      target: 20,
      limits: { extraPops: 0, maxNewTowers: null, bans: [] },
    });
    expect(res.rejected).toBe(0);
    const o = res.outcome;
    if (o.kind !== 'routes') throw new Error(o.kind);
    expect(o.easy.newTowers).toBe(0);
    expect(o.easy.slider).toBe(86_877);
    expect(o.easy.cashHi).toBe(236_877);
    expect(o.cheapest.cashHi).toBeGreaterThanOrEqual(150_000 + 82_740);
    expect(o.cheapest.cashHi).toBeLessThan(150_000 + 82_740 + 50);
    expect(o.cheapest.degree).toBe(20);
    // A17: same target, both routes valid, with a visible trade-off.
    expect(o.cheapest.newTowers).toBeGreaterThan(o.easy.newTowers);
    expect(o.frontier.length).toBeGreaterThan(2);
  });
});
