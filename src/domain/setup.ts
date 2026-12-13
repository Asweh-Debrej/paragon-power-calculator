import type { Difficulty, FamilyData, FamilyId, Profile } from '../data/profile';
import { formatPath, LANE_NAMES, t5Lane, type Lane, type Path } from './paths';
import {
  addRange,
  exact,
  priceTable,
  scaleRange,
  towerCost,
  ZERO,
  type PriceTable,
  type Range,
} from './prices';
import type { PowerInput } from './power';

/** A group of identical towers. `paid` is the actual price paid per tower, or null for the standard price. */
export interface TowerGroup {
  id: string;
  path: Path;
  count: number;
  paid: number | null;
}

export type Accounting = 'itemized' | 'total';

export interface QuickTotal {
  /** Cash paid for ordinary sacrifices (not T5s). Null = not entered. */
  cash: number | null;
  t5Owned: [boolean, boolean, boolean];
  extraT5: number;
}

export interface FamilySetup {
  accounting: Accounting;
  towers: TowerGroup[];
  total: QuickTotal;
  pops: number | null;
  income: number | null;
  /** Planned final slider for checking a setup. Null = none. */
  slider: number | null;
}

/** Resources shared by every Paragon in one game. */
export interface GameContext {
  difficulty: Difficulty;
  coop: boolean;
  players: number;
  /** T5s beyond one per path that the player can legally place (co-op, MK, Silas). */
  extraT5Allowance: number;
  geraldo: boolean;
  /** Totems placed on the map now. */
  placedTotems: number;
  /** Totems the player can still buy from Geraldo. */
  totemStock: number;
  /** Cash available now. Null = not entered (never unlimited). */
  budget: number | null;
}

export interface Issue {
  field: 'towers' | 'income' | 'totems' | 'slider' | 'context';
  severity: 'error' | 'note';
  message: string;
}

export interface LaneCoverage {
  lane: Lane;
  covered: boolean;
  /** Tower group providing it, in itemized mode. */
  groupId: string | null;
  /** Standard price of the cheapest T5 on this lane (used when missing). */
  cheapestPath: Path;
  cheapestCost: Range;
}

export interface SetupAnalysis {
  family: FamilyData;
  table: PriceTable;
  coverage: LaneCoverage[];
  missing: Lane[];
  t5Count: number;
  extraT5: number;
  ordinaryCash: Range;
  extraT5Cash: Range;
  /** Everything paid so far (estimated where no actual price is known). Not part of cash needed now. */
  historical: Range;
  issues: Issue[];
  estimateNotes: string[];
  powerInput: PowerInput;
}

export const cheapestT5 = (lane: Lane): Path => [lane === 0 ? 5 : 0, lane === 1 ? 5 : 0, lane === 2 ? 5 : 0];

export function emptySetup(): FamilySetup {
  return {
    accounting: 'itemized',
    towers: [],
    total: { cash: null, t5Owned: [false, false, false], extraT5: 0 },
    pops: null,
    income: null,
    slider: null,
  };
}

export const groupCost = (table: PriceTable, g: TowerGroup): Range =>
  g.paid !== null ? exact(g.paid * g.count) : scaleRange(towerCost(table, g.path), g.count);

export function analyzeSetup(
  profile: Profile,
  familyId: FamilyId,
  setup: FamilySetup,
  game: GameContext,
): SetupAnalysis {
  const family = profile.families.find((f) => f.id === familyId)!;
  const table = priceTable(profile, family, game.difficulty);
  const issues: Issue[] = [];
  const estimateNotes: string[] = [];
  const chimps = game.difficulty === 'chimps';

  let coverage: LaneCoverage[];
  let t5Count = 0;
  let ordinaryCash = ZERO;
  let extraT5Cash = ZERO;
  let historical = ZERO;

  if (setup.accounting === 'itemized') {
    // One required T5 per lane: the cheapest one, so the extra-T5 cash bound is as high as plausible.
    const byLane: { group: TowerGroup; each: Range }[][] = [[], [], []];
    for (const g of setup.towers) {
      const cost = groupCost(table, g);
      historical = addRange(historical, cost);
      const lane = t5Lane(g.path);
      if (lane === null) {
        ordinaryCash = addRange(ordinaryCash, cost);
      } else {
        t5Count += g.count;
        const each = g.paid !== null ? exact(g.paid) : towerCost(table, g.path);
        for (let i = 0; i < g.count; i++) byLane[lane]!.push({ group: g, each });
      }
    }
    coverage = ([0, 1, 2] as Lane[]).map((lane) => {
      const list = byLane[lane]!.sort((a, b) => a.each.hi - b.each.hi);
      for (const extra of list.slice(1)) extraT5Cash = addRange(extraT5Cash, extra.each);
      return {
        lane,
        covered: list.length > 0,
        groupId: list[0]?.group.id ?? null,
        cheapestPath: cheapestT5(lane),
        cheapestCost: towerCost(table, cheapestT5(lane)),
      };
    });
  } else {
    const q = setup.total;
    coverage = ([0, 1, 2] as Lane[]).map((lane) => ({
      lane,
      covered: q.t5Owned[lane],
      groupId: null,
      cheapestPath: cheapestT5(lane),
      cheapestCost: towerCost(table, cheapestT5(lane)),
    }));
    t5Count = q.t5Owned.filter(Boolean).length + q.extraT5;
    ordinaryCash = exact(q.cash ?? 0);
    historical = ordinaryCash;
    estimateNotes.push('Quick total: cash is your own figure for non-T5 sacrifices');
    if (q.extraT5 > 0 && !q.t5Owned.every(Boolean))
      issues.push({
        field: 'towers',
        severity: 'error',
        message: 'Extra T5s need all three required T5s first',
      });
  }

  const covered = coverage.filter((c) => c.covered).length;
  const extraT5 = Math.max(0, t5Count - covered);
  if (extraT5 > game.extraT5Allowance) {
    issues.push({
      field: 'towers',
      severity: 'error',
      message:
        game.extraT5Allowance === 0
          ? `Only one T5 per path is allowed in solo. Remove ${extraT5} T5${extraT5 > 1 ? 's' : ''}, or allow extra T5s in game settings.`
          : `${extraT5} extra T5s, but the allowance is ${game.extraT5Allowance}.`,
    });
  }
  const income = chimps ? 0 : (setup.income ?? 0);
  if (chimps && (setup.income ?? 0) > 0)
    issues.push({ field: 'income', severity: 'note', message: 'Income does not count in CHIMPS' });
  if (table.base.lo !== table.base.hi || ordinaryCash.lo !== ordinaryCash.hi)
    estimateNotes.push('Easy prices: some upgrades may cost $5 less than shown');

  const missing = coverage.filter((c) => !c.covered).map((c) => c.lane);
  return {
    family,
    table,
    coverage,
    missing,
    t5Count,
    extraT5,
    ordinaryCash,
    extraT5Cash,
    historical,
    issues,
    estimateNotes,
    powerInput: {
      priceBasis: table.paragon,
      pops: setup.pops ?? 0,
      income,
      ordinaryCash,
      extraT5Cash,
      extraT5,
      slider: setup.slider ?? 0,
      totems: game.placedTotems,
    },
  };
}

export const describeLane = (lane: Lane) => LANE_NAMES[lane];
export const describeGroup = (g: TowerGroup) => `${formatPath(g.path)} x${g.count}`;

/** Largest slider the model allows: 4.2 x the Paragon price (endpoint unverified). */
export const sliderMax = (profile: Profile, priceBasis: number): number =>
  Math.floor((priceBasis * Math.round(profile.slider.maxPriceMultiple * 1000)) / 1000);
