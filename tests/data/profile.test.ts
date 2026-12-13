import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkProfile, PROFILE_RESULT } from '../../src/data';

const raw = JSON.parse(readFileSync('src/data/profiles/btd6-58.1.json', 'utf8'));

describe('rule profile', () => {
  it('passes schema and semantic validation', () => {
    expect(PROFILE_RESULT.ok ? [] : PROFILE_RESULT.errors).toEqual([]);
  });
  it('pins a game export commit and records provenance', () => {
    expect(raw.source.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(raw.rules.status).toBe('extracted');
    expect(raw.unresolved.map((u: { id: string }) => u.id)).toEqual([
      'extraT5Cash',
      'rounding',
      'slider',
      'easyPrices',
      'discounts',
    ]);
  });
  it('has the v57 caps and constants', () => {
    const r = raw.rules;
    expect([
      r.maxPowerFromPops,
      r.maxPowerFromMoneySpent,
      r.maxPowerFromNonTier5Count,
      r.maxPowerFromTier5Count,
      r.maxInvestment,
    ]).toEqual([125000, 80000, 0, 50000, 200000]);
    expect([
      r.popsOverX,
      r.moneySpentOverX,
      r.tier5TowersMultByX,
      r.cashEarnedContributionModifier,
      r.paidContributionPenalty,
      r.totemPower,
    ]).toEqual([180, 20000, 6000, 4, 0.05, 2000]);
  });
  it('fails closed on corrupt data', () => {
    const bad = structuredClone(raw);
    bad.rules.thresholds[50] = bad.rules.thresholds[49];
    const r = checkProfile(bad);
    expect(r.ok).toBe(false);
    const neg = structuredClone(raw);
    neg.families[0].upgrades[0][0].cost = -5;
    expect(checkProfile(neg).ok).toBe(false);
    const short = structuredClone(raw);
    short.families.pop();
    expect(checkProfile(short).ok).toBe(false);
  });
});
