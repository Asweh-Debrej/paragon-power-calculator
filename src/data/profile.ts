import { z } from 'zod';

// No JIT: Zod's compiled parsers are built with `new Function`, which the deployed
// Content-Security-Policy (no 'unsafe-eval') refuses. Set here because the page and the solver
// worker both load this module before any schema is parsed.
z.config({ jitless: true });

export const FAMILY_IDS = [
  'DartMonkey',
  'BoomerangMonkey',
  'BombShooter',
  'TackShooter',
  'IceMonkey',
  'SniperMonkey',
  'MonkeySub',
  'MonkeyBuccaneer',
  'MonkeyAce',
  'WizardMonkey',
  'NinjaMonkey',
  'Druid',
  'SpikeFactory',
  'EngineerMonkey',
] as const;
export type FamilyId = (typeof FAMILY_IDS)[number];

export const DIFFICULTIES = ['easy', 'medium', 'hard', 'impoppable', 'chimps'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

const money = z.number().int().positive().max(1e9);
const upgrade = z.object({ id: z.string().min(1), name: z.string().min(1), cost: money });
const pathKey = z.string().regex(/^[0-5]{3}$/);

const difficultyRule = z.object({
  percent: z.number().int().min(50).max(200),
  mods: z.array(z.string()),
  interval: z.boolean(),
});

const family = z.object({
  id: z.enum(FAMILY_IDS),
  tower: z.string().min(1),
  paragon: z.string().min(1),
  base: money,
  paragonCost: money,
  upgrades: z.array(z.array(upgrade).length(5)).length(3),
  configs: z.array(pathKey).length(64),
});

const ProfileSchema = z.object({
  schema: z.literal(1),
  id: z.string().min(1),
  label: z.string(),
  gameVersion: z.string(),
  checked: z.string(),
  source: z.object({
    repo: z.string(),
    commit: z.string().regex(/^[0-9a-f]{40}$/),
    committedAt: z.string(),
    fileCount: z.number().int().positive(),
    manifestSha256: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  versionNote: z.string(),
  rules: z.object({
    status: z.literal('extracted'),
    thresholds: z.array(z.number().int().nonnegative()).length(100),
    maxPowerFromPops: z.number().int().positive(),
    maxPowerFromMoneySpent: z.number().int().positive(),
    maxPowerFromNonTier5Count: z.number().int().nonnegative(),
    maxPowerFromTier5Count: z.number().int().positive(),
    maxInvestment: z.number().int().positive(),
    popsOverX: z.number().int().positive(),
    moneySpentOverX: z.number().int().positive(),
    tier5TowersMultByX: z.number().int().positive(),
    cashEarnedContributionModifier: z.number().int().positive(),
    paidContributionPenalty: z.number().positive(),
    totemPower: z.number().int().positive(),
    scaling: z.record(z.string(), z.number()),
  }),
  pricing: z.object({
    status: z.string(),
    note: z.string(),
    costMods: z.record(z.string(), z.number()),
    difficulties: z.object({
      easy: difficultyRule,
      medium: difficultyRule,
      hard: difficultyRule,
      impoppable: difficultyRule,
      chimps: difficultyRule,
    }),
    sources: z.array(z.string()),
  }),
  totemShop: z.object({
    status: z.string(),
    cost: money,
    startingQuantity: z.number().int().nonnegative(),
    maxQuantity: z.number().int().positive(),
    roundsToReplenish: z.number().int().positive(),
    amountToReplenish: z.number().int().positive(),
    levelUnlockedAt: z.number().int().positive(),
  }),
  slider: z.object({
    status: z.string(),
    step: z.number().int().positive(),
    maxPriceMultiple: z.number().positive(),
    note: z.string(),
  }),
  unresolved: z.array(z.object({ id: z.string(), summary: z.string(), approach: z.string() })),
  families: z.array(family).length(14),
});

export type Profile = z.infer<typeof ProfileSchema>;
export type FamilyData = Profile['families'][number];
export type DifficultyRule = z.infer<typeof difficultyRule>;

/** Structural plus semantic checks. Returns every problem, not just the first. */
export function checkProfile(raw: unknown): { ok: true; profile: Profile } | { ok: false; errors: string[] } {
  const parsed = ProfileSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  }
  const p = parsed.data;
  const errors: string[] = [];
  const r = p.rules;
  const th = r.thresholds;
  if (th[0] !== 0) errors.push('thresholds must start at 0');
  if (th[99] !== r.maxInvestment) errors.push('last threshold must equal maxInvestment');
  for (let i = 1; i < th.length; i++)
    if (th[i]! <= th[i - 1]!) errors.push(`threshold ${i + 1} is not increasing`);
  if (r.maxPowerFromNonTier5Count !== 0) errors.push('v57 rules expect ordinary tier power cap 0');
  if (r.paidContributionPenalty !== 0.05)
    errors.push('slider markup must be exactly 0.05 for exact arithmetic');
  const ids = new Set(p.families.map((f) => f.id));
  if (ids.size !== FAMILY_IDS.length || FAMILY_IDS.some((id) => !ids.has(id)))
    errors.push('family ids must be the 14 Paragon families');
  for (const f of p.families) {
    for (const row of f.upgrades)
      for (const u of row) if (u.cost % 5 !== 0) errors.push(`${f.id} ${u.name} cost is not a multiple of 5`);
    if (f.base % 5 !== 0) errors.push(`${f.id} base cost is not a multiple of 5`);
    for (const d of DIFFICULTIES) {
      if ((f.paragonCost * p.pricing.difficulties[d].percent) % 500 !== 0)
        errors.push(`${f.id} Paragon price is not a whole multiple of $5 on ${d}`);
    }
    if (new Set(f.configs).size !== 64) errors.push(`${f.id} configs must be 64 unique paths`);
  }
  return errors.length ? { ok: false, errors } : { ok: true, profile: p };
}

export function familyById(profile: Profile, id: FamilyId): FamilyData {
  const f = profile.families.find((x) => x.id === id);
  if (!f) throw new Error(`Unknown family ${id}`);
  return f;
}
