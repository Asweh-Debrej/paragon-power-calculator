import { describe, expect, it } from 'vitest';
import { analyzeSetup } from '../../src/domain/setup';
import { checkPlan } from '../../src/domain/recipe';
import { evaluateRange } from '../../src/domain/power';
import { DART, game, group, profile, setup, threeT5s } from '../helpers';

describe('setup analysis', () => {
  it('A01: nothing owned shows all three missing T5s and $245,415 to buy', () => {
    const a = analyzeSetup(profile, DART, setup(), game());
    expect(a.missing).toEqual([0, 1, 2]);
    const missing = a.coverage.reduce((s, c) => s + c.cheapestCost.hi, 0);
    expect(missing).toBe(95_415);
    expect(missing + a.table.paragon).toBe(245_415);
  });

  it('A02: owning 500 and 050 leaves 005 for $24,615; history is $70,800 and excluded', () => {
    const s = setup({ towers: [group([5, 0, 0]), group([0, 5, 0])] });
    const recipe = {
      actions: [{ kind: 'buy' as const, path: [0, 0, 5] as const, count: 1, role: 'required' as const }],
    };
    const check = checkPlan(profile, DART, s, game(), recipe, { extraPops: 0, maxNewTowers: null }, 1);
    expect(check.problems).toEqual([]);
    expect(check.cost.total.hi).toBe(174_615);
    expect(analyzeSetup(profile, DART, s, game()).historical.hi).toBe(70_800);
  });

  it('A03/A04: $149,999 cannot buy the Paragon; $150,000 can', () => {
    const s = setup({ towers: threeT5s() });
    const plan = { actions: [] };
    expect(
      checkPlan(profile, DART, s, game({ budget: 149_999 }), plan, { extraPops: 0, maxNewTowers: null }, 1)
        .problems,
    ).toContain('over budget');
    expect(
      checkPlan(profile, DART, s, game({ budget: 150_000 }), plan, { extraPops: 0, maxNewTowers: null }, 1)
        .problems,
    ).toEqual([]);
  });

  it('A05: 22.5m and 30m pops are both D81, keeping the raw input', () => {
    for (const pops of [22_500_000, 30_000_000]) {
      const a = analyzeSetup(profile, DART, setup({ towers: threeT5s(), pops }), game());
      const r = evaluateRange(profile, a.powerInput);
      expect(r.low.degree).toBe(81);
      expect(a.powerInput.pops).toBe(pops);
      expect(r.low.damage.raw).toBe(Math.floor(pops / 180));
    }
  });

  it('A06: quick total and itemized never add up together', () => {
    const itemized = setup({ towers: [...threeT5s(), group([0, 0, 0], 50)] });
    const total = setup({
      accounting: 'total',
      towers: itemized.towers,
      total: { cash: 10_000, t5Owned: [true, true, true], extraT5: 0 },
    });
    expect(analyzeSetup(profile, DART, itemized, game()).ordinaryCash.hi).toBe(10_000);
    expect(analyzeSetup(profile, DART, total, game()).ordinaryCash.hi).toBe(10_000);
  });

  it('A07: actual paid cost is kept when difficulty changes; estimates are repriced', () => {
    const s = setup({ towers: [...threeT5s(), group([0, 4, 2], 1, 9000), group([0, 4, 2], 1)] });
    const med = analyzeSetup(profile, DART, s, game());
    const hard = analyzeSetup(profile, DART, s, game({ difficulty: 'hard' }));
    expect(med.ordinaryCash.hi).toBe(9000 + 8430);
    expect(hard.ordinaryCash.hi).toBe(9000 + 9100); // per-purchase rounding, not 8430 x 1.08
  });

  it('flags extra T5s beyond the allowance', () => {
    const s = setup({ towers: [...threeT5s(), group([0, 2, 5])] });
    expect(analyzeSetup(profile, DART, s, game()).issues[0]?.severity).toBe('error');
    expect(analyzeSetup(profile, DART, s, game({ extraT5Allowance: 1 })).issues).toEqual([]);
    expect(analyzeSetup(profile, DART, s, game({ extraT5Allowance: 1 })).extraT5).toBe(1);
  });

  it('ignores income in CHIMPS with a visible note', () => {
    const a = analyzeSetup(
      profile,
      DART,
      setup({ towers: threeT5s(), income: 90_000 }),
      game({ difficulty: 'chimps' }),
    );
    expect(a.powerInput.income).toBe(0);
    expect(a.issues.map((i) => i.message)).toContain('Income does not count in CHIMPS');
  });
});

describe('planned slider', () => {
  it('is replaced by a plan, never added to it', () => {
    const s = setup({ towers: threeT5s(), slider: 630_000 });
    const plain = checkPlan(
      profile,
      DART,
      s,
      game(),
      { actions: [] },
      { extraPops: 0, maxNewTowers: null },
      null,
    );
    expect(plain.range.low.degree).toBe(1);
    const withSlider = checkPlan(
      profile,
      DART,
      s,
      game(),
      { actions: [{ kind: 'slider', amount: 86_877 }] },
      { extraPops: 0, maxNewTowers: null },
      20,
    );
    expect(withSlider.range.low.degree).toBe(20);
  });
});
