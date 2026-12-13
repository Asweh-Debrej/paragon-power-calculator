import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  ALL_PATHS,
  clickTier,
  isLegal,
  ORDINARY_PATHS,
  pathKey,
  T5_PATHS,
  type Lane,
  type Path,
} from '../../src/domain/paths';
import { profile } from '../helpers';

describe('legal paths', () => {
  it('enumerates 64 = 49 ordinary + 15 T5', () => {
    expect(ALL_PATHS).toHaveLength(64);
    expect(ORDINARY_PATHS).toHaveLength(49);
    expect(T5_PATHS).toHaveLength(15);
  });
  it('matches the configs present in the game export for every family', () => {
    const ours = ALL_PATHS.map(pathKey).sort();
    for (const f of profile.families) expect([...f.configs].sort(), f.id).toEqual(ours);
  });
  it.each([[[3, 3, 0]], [[2, 2, 2]], [[5, 5, 5]], [[5, 3, 0]], [[1, 1, 1]]] as [Path][])('rejects %j', (p) =>
    expect(isLegal(p)).toBe(false),
  );
});

describe('clickTier', () => {
  it('switches main path in one tap, capping the old main at 2', () => {
    const r = clickTier([4, 2, 0], 1, 3);
    expect(r.path).toEqual([2, 3, 0]);
    expect(r.adjustments).toEqual([{ lane: 0, from: 4, to: 2 }]);
  });
  it('drops the weaker lane when a third path is chosen', () => {
    expect(clickTier([4, 2, 0], 2, 1).path).toEqual([4, 0, 1]);
  });
  it('steps down when the current tier is tapped again', () => {
    expect(clickTier([0, 2, 4], 2, 4).path).toEqual([0, 2, 3]);
    expect(clickTier([1, 0, 0], 0, 1).path).toEqual([0, 0, 0]);
  });
  it('always returns a legal path that honours the tap', () => {
    const legal = fc.constantFrom(...ALL_PATHS);
    fc.assert(
      fc.property(legal, fc.constantFrom<Lane>(0, 1, 2), fc.integer({ min: 1, max: 5 }), (p, lane, tier) => {
        const r = clickTier(p, lane, tier);
        expect(isLegal(r.path)).toBe(true);
        expect(r.path[lane]).toBe(p[lane] === tier ? tier - 1 : tier);
      }),
      { seed: 1, numRuns: 2000 },
    );
  });
});
