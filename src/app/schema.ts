import { z } from 'zod';
import { DIFFICULTIES, FAMILY_IDS, type FamilyId } from '../data/profile';
import { isLegal, type Lane, type Path } from '../domain/paths';
import { MAX_CASH, MAX_COUNT, MAX_POPS } from '../domain/money';
import { cheapestT5, emptySetup, type FamilySetup, type GameContext } from '../domain/setup';

export const SCHEMA_VERSION = 1;

const cash = z.number().int().min(0).max(MAX_CASH);
const count = z.number().int().min(0).max(MAX_COUNT);
const path = z
  .tuple([z.number().int(), z.number().int(), z.number().int()])
  .refine((p) => isLegal(p as Path), 'illegal path');

const towerGroup = z.object({
  id: z.string().min(1).max(40),
  path,
  count: z.number().int().min(1).max(MAX_COUNT),
  paid: cash.nullable(),
});

const setup = z.object({
  accounting: z.enum(['itemized', 'total']),
  towers: z.array(towerGroup).max(500),
  total: z.object({
    cash: cash.nullable(),
    t5Owned: z.tuple([z.boolean(), z.boolean(), z.boolean()]),
    extraT5: count,
  }),
  pops: z.number().int().min(0).max(MAX_POPS).nullable(),
  income: cash.nullable(),
  slider: cash.nullable(),
});

/** Easy: fewest new towers. Balanced: Cheapest with new sacrifices on one path. Cheapest: least cash. */
export const PREFERENCES = ['easy', 'balanced', 'cheapest'] as const;
export type Preference = (typeof PREFERENCES)[number];

const plan = z.object({
  target: z.number().int().min(1).max(100).nullable(),
  preference: z.enum(PREFERENCES),
  /** "At most N new towers" picked from the ladder; null = follow the preference. */
  towerCap: count.nullable(),
  maxNewTowers: count.nullable(),
  extraPops: z.number().int().min(0).max(MAX_POPS),
  bans: z.array(z.string().regex(/^[0-2]-[1-5]$/)).max(15),
});

const family = z.object({ setup, plan });

const game = z.object({
  difficulty: z.enum(DIFFICULTIES),
  coop: z.boolean(),
  players: z.number().int().min(1).max(4),
  extraT5Allowance: z.number().int().min(0).max(50),
  geraldo: z.boolean(),
  placedTotems: count,
  totemStock: count,
  budget: cash.nullable(),
});

export const WorkspaceSchema = z.object({
  schema: z.literal(SCHEMA_VERSION),
  profileId: z.string(),
  seq: z.number().int().min(0),
  active: z.enum(FAMILY_IDS),
  game,
  families: z.partialRecord(z.enum(FAMILY_IDS), family),
});

export type PlanPrefs = z.infer<typeof plan>;
export type FamilyState = { setup: FamilySetup; plan: PlanPrefs };
export type Workspace = Omit<z.infer<typeof WorkspaceSchema>, 'families' | 'game'> & {
  game: GameContext;
  families: Partial<Record<FamilyId, FamilyState>>;
};

export function defaultGame(): GameContext {
  return {
    difficulty: 'medium',
    coop: false,
    players: 1,
    extraT5Allowance: 0,
    geraldo: false,
    placedTotems: 0,
    totemStock: 0,
    budget: null,
  };
}

export function defaultPlan(): PlanPrefs {
  return { target: null, preference: 'easy', towerCap: null, maxNewTowers: null, extraPops: 0, bans: [] };
}

/**
 * Every Paragon needs the three T5s, and players come here knowing that, so a new Paragon starts
 * with them in place (the cheapest T5 on each path). Marking one as not built yet is the exception:
 * the plan then includes buying it.
 */
export function defaultSetup(): FamilySetup {
  const s = emptySetup();
  return {
    ...s,
    towers: ([0, 1, 2] as Lane[]).map((l) => ({ id: `r${l}`, path: cheapestT5(l), count: 1, paid: null })),
    total: { ...s.total, t5Owned: [true, true, true] },
  };
}

export const defaultFamily = (): FamilyState => ({ setup: defaultSetup(), plan: defaultPlan() });

export function defaultWorkspace(profileId: string): Workspace {
  return {
    schema: SCHEMA_VERSION,
    profileId,
    seq: 0,
    active: 'DartMonkey',
    game: defaultGame(),
    families: {},
  };
}

export const familyState = (w: Workspace, id: FamilyId = w.active): FamilyState =>
  w.families[id] ?? defaultFamily();
