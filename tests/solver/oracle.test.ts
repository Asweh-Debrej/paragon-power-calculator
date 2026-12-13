import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { FAMILY_IDS, DIFFICULTIES, type FamilyId } from '../../src/data';
import { cheapestT5 } from '../../src/domain/setup';
import { ORDINARY_PATHS, pathKey, type Lane, type Path } from '../../src/domain/paths';
import { solve, type SolveRequest } from '../../src/solver/search';
import { game, group, profile, setup } from '../helpers';
import { enumerate, type Candidate } from './oracle';

const EXISTING: Path[] = [
  [0, 2, 3],
  [0, 0, 4],
  [4, 1, 0],
  [2, 0, 3],
];

const arbRequest = fc
  .record({
    family: fc.constantFrom<FamilyId>(...FAMILY_IDS),
    difficulty: fc.constantFrom(...DIFFICULTIES),
    owned: fc.subarray<Lane>([0, 1, 2], { minLength: 1 }),
    existing: fc.option(fc.constantFrom(...EXISTING), { nil: null }),
    existingCount: fc.integer({ min: 1, max: 2 }),
    allowed: fc.uniqueArray(fc.constantFrom(...ORDINARY_PATHS.map(pathKey)), { minLength: 1, maxLength: 3 }),
    maxNew: fc.integer({ min: 0, max: 3 }),
    allowance: fc.integer({ min: 0, max: 1 }),
    geraldo: fc.boolean(),
    stock: fc.integer({ min: 0, max: 1 }),
    placed: fc.integer({ min: 0, max: 1 }),
    pops: fc.integer({ min: 0, max: 3_000_000 }),
    extraPops: fc.constantFrom(0, 0, 250_000),
  })
  .map((x) => {
    const towers = x.owned.map((l) => group(cheapestT5(l)));
    if (x.existing) towers.push(group(x.existing, x.existingCount));
    const req: SolveRequest = {
      familyId: x.family,
      setup: setup({ towers, pops: x.pops }),
      game: game({
        difficulty: x.difficulty,
        extraT5Allowance: x.allowance,
        geraldo: x.geraldo,
        totemStock: x.stock,
        placedTotems: x.placed,
      }),
      target: null,
      limits: {
        extraPops: x.extraPops,
        maxNewTowers: x.maxNew + (3 - x.owned.length),
        bans: [],
        allowedPaths: x.allowed,
      },
    };
    return req;
  });

const lexMin = (list: Candidate[], key: (c: Candidate) => number[]) =>
  list.reduce<Candidate | null>((best, c) => {
    if (!best) return c;
    const a = key(c);
    const b = key(best);
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! < b[i]! ? c : best;
    return best;
  }, null);

describe('solver vs brute-force oracle', () => {
  it('target mode: same cheapest cash and same easiest effort', () => {
    fc.assert(
      fc.property(arbRequest, fc.integer({ min: 1, max: 70 }), (base, target) => {
        const req = { ...base, target };
        const res = solve(profile, req);
        expect(res.rejected).toBe(0);
        const cands = enumerate(profile, req, { target });
        const easyDifficulty = req.game.difficulty === 'easy';
        if (!cands.length) {
          expect(res.outcome.kind).not.toBe('routes');
          return;
        }
        expect(res.outcome.kind).toBe('routes');
        if (res.outcome.kind !== 'routes') return;
        const minCash = Math.min(...cands.map((c) => c.cash));
        if (easyDifficulty) {
          expect(res.outcome.cheapest.cashHi).toBeGreaterThanOrEqual(minCash);
          expect(res.outcome.cheapest.cashHi).toBeLessThanOrEqual(minCash + 300);
        } else {
          expect(res.outcome.cheapest.cashHi).toBe(minCash);
        }
        const easy = lexMin(cands, (c) => [c.towers, c.pops, c.totems])!;
        expect([res.outcome.easy.newTowers, res.outcome.easy.extraPops, res.outcome.easy.totems]).toEqual([
          easy.towers,
          easy.pops,
          easy.totems,
        ]);
        expect(res.outcome.cheapest.degree).toBeGreaterThanOrEqual(target);
      }),
      { seed: 42, numRuns: 150 },
    );
  }, 240_000);

  it('budget mode: same highest degree', () => {
    fc.assert(
      fc.property(arbRequest, fc.double({ min: 0.8, max: 3, noNaN: true }), (base, k) => {
        const C = solveC(base);
        const budget = Math.round(C * k);
        const req = { ...base, game: { ...base.game, budget } };
        const res = solve(profile, req);
        expect(res.rejected).toBe(0);
        const cands = enumerate(profile, req, { budget });
        const best = cands.length ? Math.max(...cands.map((c) => c.degree)) : 0;
        const got = res.outcome.kind === 'routes' ? res.outcome.degree : 0;
        if (req.game.difficulty === 'easy') expect(got).toBeGreaterThanOrEqual(best - 1);
        else expect(got).toBe(best);
        expect(got).toBeLessThanOrEqual(best);
      }),
      { seed: 7, numRuns: 100 },
    );
  }, 240_000);
});

function solveC(req: SolveRequest): number {
  const f = profile.families.find((x) => x.id === req.familyId)!;
  return (f.paragonCost * profile.pricing.difficulties[req.game.difficulty].percent) / 100;
}
