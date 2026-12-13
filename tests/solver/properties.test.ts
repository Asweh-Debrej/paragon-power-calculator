import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { FAMILY_IDS, type FamilyId } from '../../src/data';
import { solve, type SolveRequest } from '../../src/solver/search';
import { game, group, profile, setup, threeT5s } from '../helpers';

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

const routes = (r: ReturnType<typeof solve>) => (r.outcome.kind === 'routes' ? r.outcome : null);

describe('solver properties', () => {
  it('more budget never lowers the best degree', () => {
    fc.assert(
      fc.property(
        family,
        difficulty,
        fc.double({ min: 1, max: 4, noNaN: true }),
        fc.double({ min: 1, max: 1.5, noNaN: true }),
        (f, d, k, m) => {
          const C =
            (profile.families.find((x) => x.id === f)!.paragonCost *
              profile.pricing.difficulties[d].percent) /
            100;
          const a = solve(profile, req(f, { game: game({ difficulty: d, budget: Math.round(C * k) }) }));
          const b = solve(profile, req(f, { game: game({ difficulty: d, budget: Math.round(C * k * m) }) }));
          expect(a.rejected + b.rejected).toBe(0);
          const da = routes(a)?.degree ?? 0;
          const db = routes(b)?.degree ?? 0;
          expect(db).toBeGreaterThanOrEqual(da);
        },
      ),
      { seed: 11, numRuns: 25 },
    );
  }, 120_000);

  it('allowing more towers or more pops never raises the cheapest cash; trade-offs are consistent', () => {
    fc.assert(
      fc.property(
        family,
        difficulty,
        fc.integer({ min: 2, max: 60 }),
        fc.integer({ min: 0, max: 6 }),
        (f, d, target, n) => {
          const base = { game: game({ difficulty: d }), target };
          const tight = routes(
            solve(profile, req(f, { ...base, limits: { extraPops: 0, maxNewTowers: n, bans: [] } })),
          );
          const loose = routes(
            solve(profile, req(f, { ...base, limits: { extraPops: 0, maxNewTowers: n + 3, bans: [] } })),
          );
          const pops = routes(
            solve(
              profile,
              req(f, { ...base, limits: { extraPops: 1_000_000, maxNewTowers: n + 3, bans: [] } }),
            ),
          );
          expect(tight && loose && pops).toBeTruthy();
          expect(loose!.cheapest.cashHi).toBeLessThanOrEqual(tight!.cheapest.cashHi);
          expect(pops!.cheapest.cashHi).toBeLessThanOrEqual(loose!.cheapest.cashHi);
          for (const o of [tight!, loose!, pops!]) {
            expect(o.cheapest.cashHi).toBeLessThanOrEqual(o.easy.cashHi);
            expect(o.easy.newTowers).toBeLessThanOrEqual(o.cheapest.newTowers);
            for (const r of o.frontier) expect(r.degree).toBeGreaterThanOrEqual(target);
          }
        },
      ),
      { seed: 12, numRuns: 25 },
    );
  }, 120_000);
});

describe('outcomes', () => {
  it('reports a cash shortfall without lowering the target (complete search)', () => {
    const r = solve(profile, req('DartMonkey', { game: game({ budget: 200_000 }), target: 40 }));
    expect(r.status).toBe('complete');
    expect(r.outcome.kind).toBe('unreachable');
    if (r.outcome.kind !== 'unreachable') return;
    expect(r.outcome.target).toBe(40);
    expect(r.outcome.reason.kind).toBe('cash');
    expect(r.outcome.closest?.degree).toBeGreaterThan(1);
    expect(r.outcome.closest!.cashHi).toBeLessThanOrEqual(200_000);
  });

  it('reports the pops needed when cash alone cannot reach the target', () => {
    const r = solve(profile, req('DartMonkey', { target: 100 }));
    expect(r.outcome.kind).toBe('unreachable');
    if (r.outcome.kind !== 'unreachable') return;
    expect(r.outcome.reason).toEqual({ kind: 'pops', needed: 120_000 * 180 - 500_000 });
  });

  it('treats a T5 ban on a missing path as impossible', () => {
    const r = solve(profile, {
      ...req('DartMonkey', { target: 1 }),
      setup: setup({ towers: [threeT5s()[0]!, threeT5s()[1]!] }),
      limits: { extraPops: 0, maxNewTowers: null, bans: ['2-5'] },
    });
    expect(r.outcome).toMatchObject({ kind: 'unreachable', reason: { kind: 'banned' } });
  });

  it('says nothing is affordable below the Paragon price, never assuming unlimited cash', () => {
    const r = solve(profile, req('DartMonkey', { game: game({ budget: 0 }) }));
    expect(r.outcome).toEqual({ kind: 'nothing-affordable', needed: 150_000 });
  });

  it('A target already met costs only the Paragon (zero additional sacrifice)', () => {
    const r = solve(profile, req('DartMonkey', { target: 1 }));
    const o = routes(r)!;
    expect(o.cheapest.cashHi).toBe(150_000);
    expect(o.cheapest.recipe.actions).toEqual([]);
  });

  it('explore mode lists cost by degree with requirements past the cash cap', () => {
    const r = solve(profile, req('DartMonkey'));
    expect(r.outcome.kind).toBe('explore');
    if (r.outcome.kind !== 'explore') return;
    const rows = r.outcome.rows;
    expect(rows[0]!.cheapest!.cashHi).toBe(150_000);
    expect(rows.at(-1)!.degree).toBe(100);
    expect(rows.at(-1)!.cheapest).toBeNull();
    expect(rows.at(-1)!.popsNeeded).toBeGreaterThan(0);
  });

  it('uses existing towers: upgrades cost no placements', () => {
    const r = solve(
      profile,
      req('DartMonkey', { target: 3, limits: { extraPops: 0, maxNewTowers: 0, bans: [] } }),
    );
    const o = routes(r)!;
    expect(o.easy.newTowers).toBe(0);
  });

  it('can cover a missing T5 by upgrading an existing tower', () => {
    const r = solve(profile, {
      ...req('DartMonkey', { target: 1 }),
      setup: setup({ towers: [threeT5s()[0]!, threeT5s()[1]!, group([0, 2, 4])] }),
    });
    const o = routes(r)!;
    // 0-2-4 -> 0-2-5 costs $21,500 vs $24,615 for a new 0-0-5.
    expect(o.cheapest.cashHi).toBe(150_000 + 21_500);
    expect(o.cheapest.recipe.actions[0]).toMatchObject({ kind: 'upgrade', role: 'required' });
  });
});

describe('performance', () => {
  it('worst realistic case (Ace on Impoppable, explore mode, existing towers) finishes', () => {
    const t0 = performance.now();
    const r = solve(profile, {
      familyId: 'MonkeyAce',
      setup: setup({ towers: [...threeT5s(), group([0, 0, 0], 6), group([0, 2, 3], 4)] }),
      game: game({ difficulty: 'impoppable', extraT5Allowance: 3, geraldo: true, totemStock: 2 }),
      target: null,
      limits: { extraPops: 2_000_000, maxNewTowers: null, bans: [] },
    });
    const ms = performance.now() - t0;
    console.log(`worst-case explore: ${ms.toFixed(0)} ms, status ${r.status}`);
    expect(r.rejected).toBe(0);
    expect(ms).toBeLessThan(30_000);
  }, 60_000);
});
