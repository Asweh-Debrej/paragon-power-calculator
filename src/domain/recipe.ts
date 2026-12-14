import type { FamilyId, Profile } from '../data/profile';
import { canUpgrade, isLegal, pathKey, t5Lane, type Lane, type Path } from './paths';
import {
  addRange,
  exact,
  priceTable,
  scaleRange,
  towerCost,
  upgradeCost,
  ZERO,
  type PriceTable,
  type Range,
} from './prices';
import { evaluateRange, powerForDegree, type DegreeRange } from './power';
import {
  analyzeSetup,
  sliderMax,
  type FamilySetup,
  type GameContext,
  type SetupAnalysis,
  type TowerGroup,
} from './setup';

export type Role = 'required' | 'extraT5' | 'sacrifice';

export type PlanAction =
  | { kind: 'buy'; path: Path; count: number; role: Role }
  | { kind: 'upgrade'; groupId: string; from: Path; to: Path; count: number; role: 'required' | 'sacrifice' }
  | { kind: 'totems'; count: number }
  | { kind: 'pops'; amount: number }
  | { kind: 'slider'; amount: number };

export interface Recipe {
  actions: PlanAction[];
}

export interface PlanCost {
  towers: Range;
  totems: Range;
  slider: number;
  paragon: number;
  /** Cash needed now. `hi` is what to have on hand; `lo` differs only on Easy. */
  total: Range;
}

export function actionCost(table: PriceTable, a: PlanAction): Range {
  switch (a.kind) {
    case 'buy':
      return scaleRange(towerCost(table, a.path), a.count);
    case 'upgrade':
      return scaleRange(upgradeCost(table, a.from, a.to), a.count);
    case 'totems':
      return scaleRange(table.totem, a.count);
    case 'slider':
      return exact(a.amount);
    case 'pops':
      return ZERO;
  }
}

export function recipeCost(table: PriceTable, recipe: Recipe): PlanCost {
  let towers = ZERO;
  let totems = ZERO;
  let slider = 0;
  for (const a of recipe.actions) {
    if (a.kind === 'buy' || a.kind === 'upgrade') towers = addRange(towers, actionCost(table, a));
    else if (a.kind === 'totems') totems = addRange(totems, actionCost(table, a));
    else if (a.kind === 'slider') slider += a.amount;
  }
  const total = addRange(addRange(towers, totems), exact(slider + table.paragon));
  return { towers, totems, slider, paragon: table.paragon, total };
}

/** Deterministic ids for towers created by a plan, so replays are reproducible. */
export const plannedGroupId = (path: Path, n: number) => `p-${pathKey(path)}-${n}`;

function mergeGroup(towers: TowerGroup[], add: TowerGroup): TowerGroup[] {
  const same = towers.find((g) => pathKey(g.path) === pathKey(add.path) && g.paid === add.paid);
  if (same) return towers.map((g) => (g === same ? { ...g, count: g.count + add.count } : g));
  return [...towers, add];
}

export interface ApplyOptions {
  /** Include actions that happen later (extra pops, final slider). True for validation, false for "Add to my setup". */
  future: boolean;
  /** Price bound used when adding to a quick total (lo for validation, hi for recording). */
  totalBound: 'lo' | 'hi';
  /** Id factory for new groups. */
  newId?: (path: Path, n: number) => string;
}

export function applyRecipe(
  table: PriceTable,
  setup: FamilySetup,
  game: GameContext,
  recipe: Recipe,
  opts: ApplyOptions,
): { setup: FamilySetup; game: GameContext; spentNow: Range } {
  let towers = setup.towers;
  let total = { ...setup.total, t5Owned: [...setup.total.t5Owned] as [boolean, boolean, boolean] };
  let pops = setup.pops;
  // A plan's slider replaces any planned check-only slider; it is never added on top.
  let slider = opts.future ? 0 : setup.slider;
  let placedTotems = game.placedTotems;
  let totemStock = game.totemStock;
  let spentNow = ZERO;
  let n = 0;
  const newId = opts.newId ?? plannedGroupId;

  for (const a of recipe.actions) {
    switch (a.kind) {
      case 'buy': {
        spentNow = addRange(spentNow, actionCost(table, a));
        if (setup.accounting === 'itemized') {
          towers = mergeGroup(towers, { id: newId(a.path, n++), path: a.path, count: a.count, paid: null });
        } else {
          const lane = t5Lane(a.path);
          if (a.role === 'required' && lane !== null) total.t5Owned[lane] = true;
          else if (a.role === 'extraT5') total = { ...total, extraT5: total.extraT5 + a.count };
          else total = { ...total, cash: (total.cash ?? 0) + actionCost(table, a)[opts.totalBound] };
        }
        break;
      }
      case 'upgrade': {
        const group = towers.find((g) => g.id === a.groupId);
        if (!group || group.count < a.count || pathKey(group.path) !== pathKey(a.from))
          throw new Error(`Upgrade refers to a tower that is not in the setup: ${a.groupId}`);
        spentNow = addRange(spentNow, actionCost(table, a));
        const step = upgradeCost(table, a.from, a.to);
        const remaining = group.count - a.count;
        towers =
          remaining > 0
            ? towers.map((g) => (g === group ? { ...g, count: remaining } : g))
            : towers.filter((g) => g !== group);
        towers = mergeGroup(towers, {
          id: newId(a.to, n++),
          path: a.to,
          count: a.count,
          paid: group.paid === null ? null : group.paid + step.hi,
        });
        break;
      }
      case 'totems':
        spentNow = addRange(spentNow, actionCost(table, a));
        placedTotems += a.count;
        totemStock -= a.count;
        break;
      case 'pops':
        if (opts.future) pops = (pops ?? 0) + a.amount;
        break;
      case 'slider':
        if (opts.future) slider = a.amount;
        break;
    }
  }
  if (!opts.future) slider = setup.slider;
  return {
    setup: { ...setup, towers, total, pops, slider },
    game: {
      ...game,
      placedTotems,
      totemStock,
      budget: game.budget === null ? null : game.budget - spentNow.hi,
    },
    spentNow,
  };
}

export interface PlanLimits {
  /** Additional pops the player is willing to earn before buying. */
  extraPops: number;
  /** Maximum new placements, or null for no limit. */
  maxNewTowers: number | null;
  /** Banned upgrades as "lane-tier" keys. A plan may not buy them (owned tiers are kept). */
  bans?: readonly string[];
}

/** True when going from `from` to `to` buys a banned tier. */
export function buysBanned(bans: ReadonlySet<string>, from: Path, to: Path): boolean {
  for (let lane = 0; lane < 3; lane++)
    for (let tier = from[lane]! + 1; tier <= to[lane]!; tier++) if (bans.has(`${lane}-${tier}`)) return true;
  return false;
}

export interface PlanCheck {
  after: SetupAnalysis;
  range: DegreeRange;
  cost: PlanCost;
  newTowers: number;
  problems: string[];
}

/** Replays a recipe through the same calculator as the setup check. */
export function checkPlan(
  profile: Profile,
  familyId: FamilyId,
  setup: FamilySetup,
  game: GameContext,
  recipe: Recipe,
  limits: PlanLimits,
  target: number | null,
): PlanCheck {
  const before = analyzeSetup(profile, familyId, setup, game);
  const table = before.table;
  const problems: string[] = [];
  const bans = new Set(limits.bans ?? []);
  let newTowers = 0;
  let pops = 0;
  let totems = 0;
  for (const a of recipe.actions) {
    if (a.kind === 'buy') {
      newTowers += a.count;
      if (!isLegal(a.path)) problems.push('illegal path');
      if (!(Number.isInteger(a.count) && a.count > 0)) problems.push('bad count');
      if (buysBanned(bans, [0, 0, 0], a.path)) problems.push('banned upgrade');
    } else if (a.kind === 'upgrade') {
      if (!canUpgrade(a.from, a.to) || !isLegal(a.to)) problems.push('illegal upgrade');
      else if (buysBanned(bans, a.from, a.to)) problems.push('banned upgrade');
      if (!(Number.isInteger(a.count) && a.count > 0)) problems.push('bad count');
    } else if (a.kind === 'pops') pops += a.amount;
    else if (a.kind === 'totems') totems += a.count;
    else if (a.kind === 'slider') {
      if (!Number.isInteger(a.amount) || a.amount < 0 || a.amount % profile.slider.step !== 0)
        problems.push('bad slider');
      if (a.amount > sliderMax(profile, table.paragon)) problems.push('slider above maximum');
    }
  }
  if (pops > limits.extraPops) problems.push('needs more pops than allowed');
  if (totems > game.totemStock || (totems > 0 && !game.geraldo)) problems.push('totems not available');
  if (limits.maxNewTowers !== null && newTowers > limits.maxNewTowers) problems.push('too many new towers');

  const applied = applyRecipe(table, setup, game, recipe, { future: true, totalBound: 'lo' });
  const after = analyzeSetup(profile, familyId, applied.setup, { ...applied.game, budget: game.budget });
  if (after.missing.length) problems.push('missing required T5');
  for (const i of after.issues) if (i.severity === 'error') problems.push(i.message);
  const cost = recipeCost(table, recipe);
  if (game.budget !== null && cost.total.hi > game.budget) problems.push('over budget');
  const range = evaluateRange(profile, after.powerInput);
  if (target !== null && range.low.degree < target) problems.push('target not reached');
  return { after, range, cost, newTowers, problems };
}

export interface Compensation {
  /** The recipe with its slider replaced by the compensating amount (no slider action when 0). */
  recipe: Recipe;
  /** Forward check of `recipe`: the actual degree, cost and any broken limit. */
  check: PlanCheck;
  /** Smallest slider reaching the target, ignoring the budget; null if even the maximum cannot. */
  sliderNeeded: number | null;
  /** Extra cash the target would need beyond the budget (0 when it fits or no budget is set). */
  cashShort: number;
  /** Power still missing at the largest usable slider (0 when the target is reached). */
  powerShort: number;
}

/**
 * Keeps an edited recipe at `target` by changing only its final slider: the smallest legal amount
 * (a multiple of the slider step, at most the slider maximum) that reaches the target under the
 * guaranteed (low) model. Within a budget the slider never exceeds what is left after the rest of
 * the recipe; when the target is out of reach it uses the smallest slider giving the best degree
 * possible, and reports the shortfall. Every candidate is replayed through `checkPlan`.
 */
export function compensateSlider(
  profile: Profile,
  familyId: FamilyId,
  setup: FamilySetup,
  game: GameContext,
  recipe: Recipe,
  limits: PlanLimits,
  target: number,
): Compensation {
  const family = profile.families.find((f) => f.id === familyId)!;
  const table = priceTable(profile, family, game.difficulty);
  const step = profile.slider.step;
  const maxSteps = Math.floor(sliderMax(profile, table.paragon) / step);
  const base = recipe.actions.filter((a) => a.kind !== 'slider');
  const at = (steps: number): Recipe => ({
    actions: steps > 0 ? [...base, { kind: 'slider', amount: steps * step }] : base,
  });
  const run = (steps: number) => checkPlan(profile, familyId, setup, game, at(steps), limits, target);
  const degreeAt = (steps: number) => run(steps).range.low.degree;
  /** Fewest slider steps in [0, cap] reaching `goal`, or null. Degree never falls as the slider grows. */
  const fewest = (goal: number, cap: number): number | null => {
    if (degreeAt(cap) < goal) return null;
    let lo = 0;
    let hi = cap;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (degreeAt(mid) >= goal) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };

  const fixed = recipeCost(table, { actions: base }).total.hi;
  const affordable =
    game.budget === null
      ? maxSteps
      : Math.max(0, Math.min(maxSteps, Math.floor((game.budget - fixed) / step)));
  const needed = fewest(target, maxSteps);
  let steps: number;
  if (needed !== null && needed <= affordable) steps = needed;
  else steps = fewest(degreeAt(affordable), affordable) ?? 0;
  const check = run(steps);
  const reached = check.range.low.degree >= target;
  return {
    recipe: at(steps),
    check,
    sliderNeeded: needed === null ? null : needed * step,
    cashShort: needed !== null && game.budget !== null ? Math.max(0, fixed + needed * step - game.budget) : 0,
    powerShort: reached ? 0 : Math.max(0, powerForDegree(profile, target) - check.range.low.total),
  };
}

export const laneOf = (a: PlanAction): Lane | null =>
  a.kind === 'buy' ? t5Lane(a.path) : a.kind === 'upgrade' ? t5Lane(a.to) : null;
