import type { FamilyId, Profile } from '../data/profile';
import {
  canUpgrade,
  isLegal,
  ORDINARY_PATHS,
  pathKey,
  tierCount,
  type Lane,
  type Path,
} from '../domain/paths';
import { degreeFor, powerForDegree } from '../domain/power';
import { towerCost, upgradeCost, type PriceTable } from '../domain/prices';
import {
  checkPlan,
  compensateSlider,
  type Compensation,
  type PlanAction,
  type Recipe,
} from '../domain/recipe';
import {
  analyzeSetup,
  cheapestT5,
  sliderMax,
  type FamilySetup,
  type GameContext,
  type SetupAnalysis,
} from '../domain/setup';
import { cheapestOrder, easyOrder, type Route } from './routes';
import {
  buildBase,
  gcd,
  INF,
  PLACEMENT_WEIGHT,
  reconstruct,
  withLayers,
  type CashDp,
  type DpItem,
} from './dp';

export interface SolveLimits {
  /** Additional pops the player will earn before buying. 0 = none. */
  extraPops: number;
  /** Maximum new tower placements, or null for no limit. */
  maxNewTowers: number | null;
  /** Banned upgrades as "lane-tier" keys, e.g. "0-5" bans the top-path T5. */
  bans: string[];
  /** Restrict new sacrifice paths (tests and events). Omit for all legal ordinary paths. */
  allowedPaths?: string[];
}

export interface SolveRequest {
  familyId: FamilyId;
  setup: FamilySetup;
  game: GameContext;
  target: number | null;
  limits: SolveLimits;
}

export interface PriceRow {
  degree: number;
  easy: Route | null;
  cheapest: Route | null;
  /** When unreachable: extra pops needed with cash maxed, or null if pops can't help. */
  popsNeeded: number | null;
}

export type SolveOutcome =
  | {
      kind: 'routes';
      degree: number;
      frontier: Route[];
      easy: Route;
      cheapest: Route;
      /** Cheapest with every new sacrifice tower on one path; null if none fits the limits. */
      balanced: Route | null;
    }
  | { kind: 'unreachable'; target: number; reason: Shortfall; closest: Route | null }
  | { kind: 'nothing-affordable'; needed: number }
  | { kind: 'explore'; rows: PriceRow[] };

export type Shortfall =
  | { kind: 'cash'; needed: number; short: number }
  | { kind: 'pops'; needed: number }
  | { kind: 'towers'; needed: number }
  | { kind: 'banned' }
  | { kind: 'impossible' };

export interface SolveResult {
  outcome: SolveOutcome;
  /** complete: exact under the model for the stated options. best-found: a search limit applied. */
  status: 'complete' | 'best-found';
  notes: string[];
  /** Internal consistency failures (must stay empty; tests enforce it). */
  rejected: number;
}

const MAX_ASSIGNMENTS = 64;
const MAX_LAYER_BYTES = 32_000_000;

interface CoverOption {
  lane: Lane;
  kind: 'buy' | 'upgrade';
  path: Path;
  from?: Path;
  groupId?: string;
  costHi: number;
  costLo: number;
  /** Sacrifice cash lost when an existing tower becomes a required T5 (lo bound). */
  lossLo: number;
  placements: number;
  clicks: number;
}

interface Assignment {
  options: CoverOption[];
  costHi: number;
  costLo: number;
  lossLo: number;
  placements: number;
  clicks: number;
  used: Map<string, number>;
}

interface NewItem extends DpItem {
  path: Path;
  costHi: number;
}
interface LayerOption extends DpItem {
  groupId: string;
  from: Path;
  to: Path;
  costHi: number;
}

interface Context {
  profile: Profile;
  req: SolveRequest;
  base: SetupAnalysis;
  table: PriceTable;
  C: number;
  damage0: number;
  S0: number;
  E0: number;
  T0: number;
  sliderMax: number;
  step: number;
  banned: Set<string>;
  extraPath: Path | null;
  extraCost: { hi: number; lo: number };
  pruned: boolean;
  notes: Set<string>;
}

interface Plan {
  a: number;
  e: number;
  t: number;
  s: number;
  slider: number;
  pops: number;
  cashHi: number;
  towers: number;
  clicks: number;
  degree: number;
}

interface Prepared {
  assignment: Assignment;
  newItems: NewItem[];
  layers: LayerOption[][];
  dp: CashDp;
  unit: number;
}

const r = (p: Profile) => p.rules;

function allowedPath(ctx: Context, p: Path, from: Path = [0, 0, 0]): boolean {
  for (let lane = 0; lane < 3; lane++)
    for (let tier = from[lane]! + 1; tier <= p[lane]!; tier++)
      if (ctx.banned.has(`${lane}-${tier}`)) return false;
  return true;
}

function cashPower(ctx: Context, S: number, I: number): number {
  const units = 21 * S + 20 * I;
  if (units >= 84 * ctx.C) return r(ctx.profile).maxPowerFromMoneySpent;
  const num = r(ctx.profile).moneySpentOverX * units;
  return (num - (num % (21 * ctx.C))) / (21 * ctx.C);
}

function damagePower(ctx: Context, extra: number): number {
  const u = ctx.damage0 + extra;
  const rules = r(ctx.profile);
  if (u >= rules.maxPowerFromPops * rules.popsOverX) return rules.maxPowerFromPops;
  return (u - (u % rules.popsOverX)) / rules.popsOverX;
}

/** Smallest legal slider giving at least `need` cash power with sacrifice cash S; null if impossible. */
function minSlider(ctx: Context, S: number, need: number): number | null {
  if (need <= 0) return 0;
  if (need > r(ctx.profile).maxPowerFromMoneySpent) return null;
  const K = Math.ceil((21 * ctx.C * need) / r(ctx.profile).moneySpentOverX);
  let I = Math.max(0, Math.ceil((K - 21 * S) / 20));
  I = Math.ceil(I / ctx.step) * ctx.step;
  while (cashPower(ctx, S, I) < need) I += ctx.step; // guards float edge cases; normally zero iterations
  return I <= ctx.sliderMax ? I : null;
}

function prepareContext(profile: Profile, req: SolveRequest): Context {
  const base = analyzeSetup(profile, req.familyId, req.setup, req.game);
  const table = base.table;
  const banned = new Set(req.limits.bans);
  const ctx: Context = {
    profile,
    req,
    base,
    table,
    C: table.paragon,
    damage0: base.powerInput.pops + r(profile).cashEarnedContributionModifier * base.powerInput.income,
    S0: base.ordinaryCash.lo,
    E0: base.extraT5,
    T0: req.game.placedTotems,
    sliderMax: sliderMax(profile, table.paragon),
    step: profile.slider.step,
    banned,
    extraPath: null,
    extraCost: { hi: 0, lo: 0 },
    pruned: false,
    notes: new Set(),
  };
  let best: Path | null = null;
  for (const lane of [0, 1, 2] as Lane[]) {
    const p = cheapestT5(lane);
    if (!allowedPath(ctx, p)) continue;
    if (!best || towerCost(table, p).hi < towerCost(table, best).hi) best = p;
  }
  ctx.extraPath = best;
  if (best) ctx.extraCost = towerCost(table, best);
  return ctx;
}

function coverOptions(ctx: Context): CoverOption[][] | null {
  const { base, table } = ctx;
  const out: CoverOption[][] = [];
  for (const lane of base.missing) {
    const list: CoverOption[] = [];
    const t5 = cheapestT5(lane);
    if (allowedPath(ctx, t5)) {
      const c = towerCost(table, t5);
      list.push({
        lane,
        kind: 'buy',
        path: t5,
        costHi: c.hi,
        costLo: c.lo,
        lossLo: 0,
        placements: 1,
        clicks: 5,
      });
    }
    if (ctx.req.setup.accounting === 'itemized') {
      const seen = new Set<string>();
      for (const g of ctx.req.setup.towers) {
        if (g.path.some((t, i) => i !== lane && t > 2)) continue;
        const to = [...g.path] as [number, number, number];
        to[lane] = 5;
        if (!isLegal(to) || !allowedPath(ctx, to, g.path)) continue;
        const sig = `${pathKey(g.path)}|${g.paid}`;
        if (seen.has(sig)) continue;
        seen.add(sig);
        const c = upgradeCost(table, g.path, to);
        const each = g.paid !== null ? g.paid : towerCost(table, g.path).lo;
        list.push({
          lane,
          kind: 'upgrade',
          path: to,
          from: g.path,
          groupId: g.id,
          costHi: c.hi,
          costLo: c.lo,
          lossLo: each,
          placements: 0,
          clicks: 5 - g.path[lane]!,
        });
      }
    }
    if (!list.length) return null;
    out.push(list);
  }
  return out;
}

function assignments(ctx: Context, lanes: CoverOption[][]): Assignment[] {
  let combos: CoverOption[][] = [[]];
  for (const list of lanes) {
    const next: CoverOption[][] = [];
    for (const c of combos) for (const o of list) next.push([...c, o]);
    combos = next;
  }
  const groupCount = new Map(ctx.req.setup.towers.map((g) => [g.id, g.count]));
  const valid: Assignment[] = [];
  for (const options of combos) {
    const used = new Map<string, number>();
    let ok = true;
    for (const o of options) {
      if (o.kind !== 'upgrade') continue;
      const n = (used.get(o.groupId!) ?? 0) + 1;
      if (n > (groupCount.get(o.groupId!) ?? 0)) ok = false;
      used.set(o.groupId!, n);
    }
    if (!ok) continue;
    valid.push({
      options,
      used,
      costHi: options.reduce((s, o) => s + o.costHi, 0),
      costLo: options.reduce((s, o) => s + o.costLo, 0),
      lossLo: options.reduce((s, o) => s + o.lossLo, 0),
      placements: options.reduce((s, o) => s + o.placements, 0),
      clicks: options.reduce((s, o) => s + o.clicks, 0),
    });
  }
  if (valid.length > MAX_ASSIGNMENTS) {
    // Keep the cheapest-looking assignments; the search is then labelled best-found.
    valid.sort((x, y) => x.costHi + x.lossLo - (y.costHi + y.lossLo) || x.placements - y.placements);
    valid.length = MAX_ASSIGNMENTS;
    ctx.pruned = true;
  }
  return valid;
}

interface TowerLayer {
  groupId: string;
  from: Path;
  count: number;
  options: { to: Path; costHi: number; delta: number; clicks: number }[];
}

interface Shared {
  unit: number;
  size: number;
  newItems: NewItem[];
  base: CashDp;
  towers: TowerLayer[];
  cache: Map<string, Prepared>;
}

function prepareShared(ctx: Context, maxDollars: number): Shared {
  const { table } = ctx;
  const allowed = ctx.req.limits.allowedPaths ? new Set(ctx.req.limits.allowedPaths) : null;
  const rawNew = ORDINARY_PATHS.filter(
    (p) => (!allowed || allowed.has(pathKey(p))) && allowedPath(ctx, p),
  ).map((p) => {
    const c = towerCost(table, p);
    return { path: p, costHi: c.hi, delta: c.hi - c.lo, clicks: tierCount(p) };
  });
  // Same price: keep the fewest clicks, then the lowest uncertainty.
  const byCost = new Map<number, (typeof rawNew)[number]>();
  for (const x of rawNew) {
    const prev = byCost.get(x.costHi);
    if (!prev || x.clicks < prev.clicks || (x.clicks === prev.clicks && x.delta < prev.delta))
      byCost.set(x.costHi, x);
  }
  const newRaw = [...byCost.values()].sort((a, b) => a.costHi - b.costHi);

  const towers: TowerLayer[] = [];
  if (ctx.req.setup.accounting === 'itemized') {
    for (const g of ctx.req.setup.towers) {
      if (g.path.includes(5)) continue;
      const byC = new Map<number, TowerLayer['options'][number]>();
      for (const to of ORDINARY_PATHS) {
        if (pathKey(to) === pathKey(g.path) || !canUpgrade(g.path, to) || !allowedPath(ctx, to, g.path))
          continue;
        const c = upgradeCost(table, g.path, to);
        const o = { to, costHi: c.hi, delta: c.hi - c.lo, clicks: tierCount(to) - tierCount(g.path) };
        const prev = byC.get(o.costHi);
        if (!prev || o.clicks < prev.clicks) byC.set(o.costHi, o);
      }
      if (byC.size)
        towers.push({
          groupId: g.id,
          from: g.path,
          count: g.count,
          options: [...byC.values()].sort((a, b) => a.costHi - b.costHi),
        });
    }
  }

  let unit = 0;
  for (const x of newRaw) unit = gcd(unit, x.costHi);
  for (const t of towers) for (const o of t.options) unit = gcd(unit, o.costHi);
  unit = unit || 5;
  const maxItem = Math.max(0, ...newRaw.map((x) => x.costHi));
  const size = Math.max(0, Math.ceil(Math.min(maxDollars, 4 * ctx.C + 2 * maxItem) / unit));
  const newItems: NewItem[] = newRaw.map((x) => ({
    path: x.path,
    costHi: x.costHi,
    units: x.costHi / unit,
    weight: PLACEMENT_WEIGHT + x.clicks,
    delta: x.delta,
  }));
  return { unit, size, newItems, base: buildBase(size, newItems), towers, cache: new Map() };
}

function prepare(ctx: Context, shared: Shared, assignment: Assignment): Prepared {
  const sig = [...assignment.used]
    .sort()
    .map(([k, v]) => `${k}:${v}`)
    .join(',');
  const hit = shared.cache.get(sig);
  if (hit) return { ...hit, assignment };
  let layers: LayerOption[][] = [];
  for (const t of shared.towers) {
    const free = t.count - (assignment.used.get(t.groupId) ?? 0);
    const options = t.options.map((o) => ({
      groupId: t.groupId,
      from: t.from,
      to: o.to,
      costHi: o.costHi,
      units: o.costHi / shared.unit,
      weight: o.clicks,
      delta: o.delta,
    }));
    for (let i = 0; i < free; i++) layers.push(options);
  }
  if (layers.length * (shared.size + 1) > MAX_LAYER_BYTES) {
    layers = layers.slice(0, Math.floor(MAX_LAYER_BYTES / (shared.size + 1)));
    ctx.pruned = true;
    ctx.notes.add('Only some existing towers were considered for upgrades (search limit).');
  }
  const prepared: Prepared = {
    assignment,
    newItems: shared.newItems,
    layers,
    dp: withLayers(shared.base, layers),
    unit: shared.unit,
  };
  shared.cache.set(sig, prepared);
  return prepared;
}

/** Everything fixed by an (assignment, extras, totems) combination. */
interface Combo {
  a: number;
  e: number;
  t: number;
  fixedHi: number;
  towers: number;
  clicks: number;
  otherPower: number;
  baseS: number;
}

function combos(ctx: Context, prepared: Prepared[]): Combo[] {
  const rules = r(ctx.profile);
  const g = ctx.req.game;
  const allowance = Math.max(0, g.extraT5Allowance - ctx.E0);
  const usefulExtras = Math.max(
    0,
    Math.ceil((rules.maxPowerFromTier5Count - rules.tier5TowersMultByX * ctx.E0) / rules.tier5TowersMultByX),
  );
  const eMax = ctx.extraPath ? Math.min(allowance, usefulExtras) : 0;
  const tMax = g.geraldo ? Math.min(g.totemStock, Math.ceil(rules.maxInvestment / rules.totemPower)) : 0;
  const out: Combo[] = [];
  prepared.forEach((p, a) => {
    for (let e = 0; e <= eMax; e++)
      for (let t = 0; t <= tMax; t++) {
        const extraPower = Math.min(rules.maxPowerFromTier5Count, rules.tier5TowersMultByX * (ctx.E0 + e));
        out.push({
          a,
          e,
          t,
          fixedHi: ctx.C + p.assignment.costHi + e * ctx.extraCost.hi + t * ctx.table.totem.hi,
          towers: p.assignment.placements + e,
          clicks: p.assignment.clicks + e * 5,
          otherPower: extraPower + rules.totemPower * (ctx.T0 + t),
          baseS: ctx.S0 - p.assignment.lossLo,
        });
      }
  });
  return out;
}

/** Cheapest way (slider and extra pops) to reach `need` power at sum index s of a combo. */
function costAt(
  ctx: Context,
  prep: Prepared,
  c: Combo,
  s: number,
  need: number,
  usePops: boolean,
): Plan | null {
  const w = prep.dp.weight[s]!;
  if (w === INF) return null;
  const sumHi = s * prep.unit;
  const S = c.baseS + sumHi - prep.dp.delta[s]!;
  const towers = c.towers + Math.floor(w / PLACEMENT_WEIGHT);
  if (ctx.req.limits.maxNewTowers !== null && towers > ctx.req.limits.maxNewTowers) return null;
  const rules = r(ctx.profile);
  const d0 = damagePower(ctx, 0);
  let pops = 0;
  let slider: number | null;
  const restNoSlider = need - cashPower(ctx, S, 0) - c.otherPower;
  if (restNoSlider <= d0) {
    slider = 0;
  } else if (usePops && ctx.req.limits.extraPops > 0) {
    const popsCap = Math.max(0, rules.maxPowerFromPops * rules.popsOverX - ctx.damage0);
    const allowed = Math.min(ctx.req.limits.extraPops, popsCap);
    const needPops = restNoSlider * rules.popsOverX - ctx.damage0;
    if (restNoSlider <= rules.maxPowerFromPops && needPops <= allowed) {
      slider = 0;
      pops = Math.max(0, needPops);
    } else {
      const dMax = damagePower(ctx, allowed);
      slider = minSlider(ctx, S, need - dMax - c.otherPower);
      if (slider === null) return null;
      const restAfter = need - cashPower(ctx, S, slider) - c.otherPower;
      pops = restAfter <= d0 ? 0 : Math.max(0, restAfter * rules.popsOverX - ctx.damage0);
    }
  } else {
    slider = minSlider(ctx, S, need - d0 - c.otherPower);
    if (slider === null) return null;
  }
  const total = Math.min(
    rules.maxInvestment,
    damagePower(ctx, pops) + cashPower(ctx, S, slider) + c.otherPower,
  );
  return {
    a: c.a,
    e: c.e,
    t: c.t,
    s,
    slider,
    pops,
    cashHi: c.fixedHi + sumHi + slider,
    towers,
    clicks: c.clicks + (w % PLACEMENT_WEIGHT),
    degree: degreeFor(ctx.profile, total),
  };
}

function dominates(x: Plan, y: Plan): boolean {
  const le = x.cashHi <= y.cashHi && x.towers <= y.towers && x.pops <= y.pops && x.t <= y.t;
  const lt = x.cashHi < y.cashHi || x.towers < y.towers || x.pops < y.pops || x.t < y.t;
  return le && lt;
}

/**
 * Pareto plans reaching `degree` (cash, towers, pops, totems), optionally within budget.
 * Sums past the slider-free point plus one item are never needed: dropping an item from such a
 * composition keeps the target, costs less and needs no more towers.
 */
function frontierAt(
  ctx: Context,
  prepared: Prepared[],
  cs: Combo[],
  degree: number,
  budget: number | null,
): Plan[] {
  const need = powerForDegree(ctx.profile, degree);
  const best = new Map<number, Plan>();
  const popsModes = ctx.req.limits.extraPops > 0 ? [false, true] : [false];
  const d0 = damagePower(ctx, 0);
  for (const c of cs) {
    const prep = prepared[c.a]!;
    const maxUnits = Math.max(
      1,
      ...prep.newItems.map((i) => i.units),
      ...prep.layers.flatMap((l) => l.map((o) => o.units)),
    );
    const cashNeed = Math.max(0, need - d0 - c.otherPower);
    const sNeeded = Math.ceil((cashNeed * ctx.C) / r(ctx.profile).moneySpentOverX) - c.baseS;
    const sLimit = Math.min(prep.dp.size, Math.max(0, Math.ceil(sNeeded / prep.unit)) + 2 * maxUnits);
    for (let s = 0; s <= sLimit; s++) {
      if (prep.dp.weight[s] === INF) continue;
      for (const usePops of popsModes) {
        const p = costAt(ctx, prep, c, s, need, usePops);
        if (!p || (budget !== null && p.cashHi > budget)) continue;
        const k = (p.towers * 2 + (p.pops > 0 ? 1 : 0)) * 1024 + p.t;
        const prev = best.get(k);
        if (
          !prev ||
          p.cashHi < prev.cashHi ||
          (p.cashHi === prev.cashHi &&
            (p.pops < prev.pops || (p.pops === prev.pops && p.clicks < prev.clicks)))
        )
          best.set(k, p);
      }
    }
  }
  const list = [...best.values()];
  return list.filter((p) => !list.some((q) => q !== p && dominates(q, p)));
}

function maxDegreeWithin(ctx: Context, prepared: Prepared[], cs: Combo[], budget: number): number {
  const rules = r(ctx.profile);
  const allowedPops = Math.min(
    ctx.req.limits.extraPops,
    Math.max(0, rules.maxPowerFromPops * rules.popsOverX - ctx.damage0),
  );
  const dmg = damagePower(ctx, allowedPops);
  let best = 0;
  for (const c of cs) {
    const prep = prepared[c.a]!;
    for (let s = 0; s <= prep.dp.size; s++) {
      const w = prep.dp.weight[s]!;
      if (w === INF) continue;
      const sumHi = s * prep.unit;
      const room = budget - c.fixedHi - sumHi;
      if (room < 0) continue;
      const towers = c.towers + Math.floor(w / PLACEMENT_WEIGHT);
      if (ctx.req.limits.maxNewTowers !== null && towers > ctx.req.limits.maxNewTowers) continue;
      const S = c.baseS + sumHi - prep.dp.delta[s]!;
      const I = Math.floor(Math.min(room, ctx.sliderMax) / ctx.step) * ctx.step;
      const total = Math.min(rules.maxInvestment, dmg + cashPower(ctx, S, I) + c.otherPower);
      best = Math.max(best, degreeFor(ctx.profile, total));
      if (best === 100) return best;
    }
  }
  return best;
}

function toRecipe(ctx: Context, prepared: Prepared[], p: Plan): Recipe {
  const prep = prepared[p.a]!;
  const actions: PlanAction[] = [];
  for (const o of prep.assignment.options) {
    if (o.kind === 'buy') actions.push({ kind: 'buy', path: o.path, count: 1, role: 'required' });
    else
      actions.push({
        kind: 'upgrade',
        groupId: o.groupId!,
        from: o.from!,
        to: o.path,
        count: 1,
        role: 'required',
      });
  }
  if (p.e > 0) actions.push({ kind: 'buy', path: ctx.extraPath!, count: p.e, role: 'extraT5' });
  const { layerChoices, newPicks } = reconstruct(prep.dp, p.s, prep.newItems, prep.layers);
  const ups = new Map<string, { groupId: string; from: Path; to: Path; count: number }>();
  layerChoices.forEach((c, u) => {
    if (c < 0) return;
    const o = prep.layers[u]![c]!;
    const k = `${o.groupId}|${pathKey(o.to)}`;
    const prev = ups.get(k);
    ups.set(
      k,
      prev ? { ...prev, count: prev.count + 1 } : { groupId: o.groupId, from: o.from, to: o.to, count: 1 },
    );
  });
  for (const u of ups.values()) actions.push({ kind: 'upgrade', ...u, role: 'sacrifice' });
  const buys = new Map<string, { path: Path; count: number }>();
  for (const i of newPicks) {
    const it = prep.newItems[i]!;
    const k = pathKey(it.path);
    buys.set(k, { path: it.path, count: (buys.get(k)?.count ?? 0) + 1 });
  }
  for (const b of [...buys.values()].sort(
    (x, y) => towerCost(ctx.table, y.path).hi - towerCost(ctx.table, x.path).hi,
  ))
    actions.push({ kind: 'buy', path: b.path, count: b.count, role: 'sacrifice' });
  if (p.t > 0) actions.push({ kind: 'totems', count: p.t });
  if (p.pops > 0) actions.push({ kind: 'pops', amount: p.pops });
  if (p.slider > 0) actions.push({ kind: 'slider', amount: p.slider });
  return { actions };
}

const recipeKey = (r: Recipe) =>
  r.actions
    .map((a) =>
      a.kind === 'buy'
        ? `b${pathKey(a.path)}x${a.count}`
        : a.kind === 'upgrade'
          ? `u${a.groupId}:${pathKey(a.to)}x${a.count}`
          : a.kind === 'slider'
            ? `s${a.amount}`
            : a.kind === 'pops'
              ? `p${a.amount}`
              : `t${a.count}`,
    )
    .join(',');

function finalize(
  ctx: Context,
  prepared: Prepared[],
  plans: Plan[],
  target: number,
  counter: { rejected: number },
): Route[] {
  const routes: Route[] = [];
  const seen = new Set<string>();
  for (const p of plans) {
    const recipe = toRecipe(ctx, prepared, p);
    const key = recipeKey(recipe);
    if (seen.has(key)) continue;
    seen.add(key);
    const check = checkPlan(
      ctx.profile,
      ctx.req.familyId,
      ctx.req.setup,
      ctx.req.game,
      recipe,
      {
        extraPops: ctx.req.limits.extraPops,
        maxNewTowers: ctx.req.limits.maxNewTowers,
        bans: ctx.req.limits.bans,
      },
      target,
    );
    if (check.problems.length || check.cost.total.hi !== p.cashHi) {
      counter.rejected++;
      continue;
    }
    if (check.cost.total.lo !== check.cost.total.hi)
      ctx.notes.add('Easy prices: cash may be up to a few dollars lower.');
    routes.push({
      recipe,
      degree: check.range.low.degree,
      degreeHigh: check.range.high.degree,
      cashHi: check.cost.total.hi,
      cashLo: check.cost.total.lo,
      newTowers: check.newTowers,
      clicks: p.clicks,
      extraPops: p.pops,
      totems: p.t,
      slider: p.slider,
      key,
    });
  }
  return routes.sort(
    (x, y) => x.newTowers - y.newTowers || x.cashHi - y.cashHi || x.key.localeCompare(y.key),
  );
}

const pick = (routes: Route[], order: (a: Route, b: Route) => number) => [...routes].sort(order)[0]!;

type Buy = Extract<PlanAction, { kind: 'buy' }>;
const isSacrificeBuy = (a: PlanAction): a is Buy => a.kind === 'buy' && a.role === 'sacrifice';

/**
 * Balanced: Cheapest's recipe with every new sacrifice tower on one path. A tower that replaces
 * slider cash saves about 1/21 of what it replaces whatever its price, so the priciest allowed
 * paths come within the last tower's rounding of Cheapest's saving, with the fewest towers.
 * Upgrades, T5s, totems and pops stay as Cheapest has them. The count is searched and the slider
 * recomputed by compensateSlider, so every candidate is replayed through checkPlan under the low
 * model, the limits and the budget, like any recipe edit.
 */
function balancedRoute(ctx: Context, cheapest: Route, degree: number): Route | null {
  const actions = cheapest.recipe.actions;
  const sac = actions.filter(isSacrificeBuy);
  if (new Set(sac.map((a) => pathKey(a.path))).size <= 1) return cheapest;
  const sacCash = sac.reduce((s, a) => s + towerCost(ctx.table, a.path).hi * a.count, 0);
  const sacClicks = sac.reduce((s, a) => s + tierCount(a.path) * a.count, 0);
  const rest = actions.filter((a) => !isSacrificeBuy(a) && a.kind !== 'slider');
  const firstSac = actions.findIndex(isSacrificeBuy);
  const insertAt = actions.slice(0, firstSac).filter((a) => a.kind !== 'slider').length;

  const allowed = ctx.req.limits.allowedPaths ? new Set(ctx.req.limits.allowedPaths) : null;
  const byCost = new Map<number, Path>();
  for (const p of ORDINARY_PATHS) {
    if ((allowed && !allowed.has(pathKey(p))) || !allowedPath(ctx, p)) continue;
    const c = towerCost(ctx.table, p).hi;
    const prev = byCost.get(c);
    if (!prev || tierCount(p) < tierCount(prev)) byCost.set(c, p);
  }
  const candidates = [...byCost.entries()]
    .sort((a, b) => b[0] - a[0])
    .slice(0, 3)
    .map(([, p]) => p);
  const limits = {
    extraPops: ctx.req.limits.extraPops,
    maxNewTowers: ctx.req.limits.maxNewTowers,
    bans: ctx.req.limits.bans,
  };

  let best: { comp: Compensation; path: Path; count: number } | null = null;
  for (const path of candidates) {
    const memo = new Map<number, Compensation | null>();
    const tryCount = (n: number): Compensation | null => {
      if (n < 1) return null;
      if (memo.has(n)) return memo.get(n)!;
      const buy: Buy = { kind: 'buy', path, count: n, role: 'sacrifice' };
      const recipe: Recipe = { actions: [...rest.slice(0, insertAt), buy, ...rest.slice(insertAt)] };
      const comp = compensateSlider(
        ctx.profile,
        ctx.req.familyId,
        ctx.req.setup,
        ctx.req.game,
        recipe,
        limits,
        degree,
      );
      const ok = comp.check.problems.length === 0 && comp.check.range.low.degree >= degree;
      memo.set(n, ok ? comp : null);
      return ok ? comp : null;
    };
    const cost = (n: number) => tryCount(n)?.check.cost.total.hi ?? Infinity;
    // Cash against count falls until the slider reaches zero, then rises: start near Cheapest's
    // sacrifice cash and walk downhill, preferring fewer towers on a tie.
    const start = Math.max(1, Math.round(sacCash / towerCost(ctx.table, path).hi));
    let n = start;
    for (let d = -3; d <= 3; d++) if (cost(start + d) < cost(n)) n = start + d;
    for (let i = 0; i < 400 && n > 1 && cost(n - 1) <= cost(n); i++) n--;
    for (let i = 0; i < 400 && cost(n + 1) < cost(n); i++) n++;
    const comp = tryCount(n);
    if (!comp) continue;
    const better =
      !best ||
      comp.check.cost.total.hi < best.comp.check.cost.total.hi ||
      (comp.check.cost.total.hi === best.comp.check.cost.total.hi &&
        comp.check.newTowers < best.comp.check.newTowers);
    if (better) best = { comp, path, count: n };
  }
  if (!best) return null;
  const { comp, path, count } = best;
  const slider = comp.recipe.actions.find((a) => a.kind === 'slider');
  return {
    recipe: comp.recipe,
    degree: comp.check.range.low.degree,
    degreeHigh: comp.check.range.high.degree,
    cashHi: comp.check.cost.total.hi,
    cashLo: comp.check.cost.total.lo,
    newTowers: comp.check.newTowers,
    clicks: cheapest.clicks - sacClicks + count * tierCount(path),
    extraPops: cheapest.extraPops,
    totems: cheapest.totems,
    slider: slider?.kind === 'slider' ? slider.amount : 0,
    key: recipeKey(comp.recipe),
  };
}

export { cheapestOrder, easyOrder, type Route };

export function solve(profile: Profile, req: SolveRequest): SolveResult {
  const ctx = prepareContext(profile, req);
  const counter = { rejected: 0 };
  const budget = req.game.budget;
  const finish = (outcome: SolveOutcome): SolveResult => ({
    outcome,
    status: ctx.pruned ? 'best-found' : 'complete',
    notes: [...ctx.notes],
    rejected: counter.rejected,
  });

  const lanes = coverOptions(ctx);
  if (!lanes)
    return finish({
      kind: 'unreachable',
      target: req.target ?? 1,
      reason: { kind: 'banned' },
      closest: null,
    });
  const asg = assignments(ctx, lanes);
  if (!asg.length)
    return finish({
      kind: 'unreachable',
      target: req.target ?? 1,
      reason: { kind: 'impossible' },
      closest: null,
    });

  const minFixed = ctx.C + Math.min(...asg.map((a) => a.costHi));
  const capDollars = 4 * ctx.C + 2 * Math.max(...ORDINARY_PATHS.map((p) => towerCost(ctx.table, p).hi));
  const neededDollars = (degree: number) => {
    const need = powerForDegree(profile, degree);
    return (
      Math.ceil((need * ctx.C) / r(profile).moneySpentOverX) +
      2 * Math.max(...ORDINARY_PATHS.map((p) => towerCost(ctx.table, p).hi))
    );
  };
  let maxDollars = capDollars;
  if (budget !== null) maxDollars = Math.min(maxDollars, Math.max(0, budget - minFixed));
  if (req.target !== null) maxDollars = Math.min(maxDollars, neededDollars(req.target));
  const shared = prepareShared(ctx, maxDollars);
  if (
    shared.newItems.some((i) => i.delta > 0) ||
    shared.towers.some((t) => t.options.some((o) => o.delta > 0))
  ) {
    // One composition is kept per cash sum, so with uncertain Easy prices the cheapest can be off by a few dollars.
    ctx.pruned = true;
    ctx.notes.add('Easy prices are uncertain by $5 on some upgrades, so costs are within a few dollars.');
  }
  const prepared = asg.map((a) => prepare(ctx, shared, a));
  const cs = combos(ctx, prepared);

  const routesAt = (degree: number, within: number | null) => {
    const plans = frontierAt(ctx, prepared, cs, degree, within);
    return finalize(ctx, prepared, plans, degree, counter);
  };
  const pack = (degree: number, frontier: Route[]): SolveOutcome => {
    const cheapest = pick(frontier, cheapestOrder);
    return {
      kind: 'routes',
      degree,
      frontier,
      easy: pick(frontier, easyOrder),
      cheapest,
      balanced: balancedRoute(ctx, cheapest, degree),
    };
  };

  if (budget !== null && budget < minFixed) {
    return finish({ kind: 'nothing-affordable', needed: minFixed });
  }

  if (req.target !== null) {
    const frontier = routesAt(req.target, budget);
    if (frontier.length) return finish(pack(req.target, frontier));
    // Diagnose: cash, placement limit, or pops.
    const closest = budget !== null ? closestWithin(ctx, prepared, cs, budget, counter) : null;
    const unlimited = { ...ctx, req: { ...req, limits: { ...req.limits, maxNewTowers: null } } };
    // The DP above may be truncated by the budget; rebuild it at full range to size the shortfall exactly.
    const fullShared = budget !== null ? prepareShared(ctx, neededDollars(req.target)) : shared;
    const fullPrepared = budget !== null ? asg.map((a) => prepare(ctx, fullShared, a)) : prepared;
    const fullCombos = budget !== null ? combos(ctx, fullPrepared) : cs;
    const noBudget = frontierAt(ctx, fullPrepared, fullCombos, req.target, null);
    if (noBudget.length && budget !== null) {
      const cheapest = Math.min(...noBudget.map((p) => p.cashHi));
      return finish({
        kind: 'unreachable',
        target: req.target,
        reason: { kind: 'cash', needed: cheapest, short: cheapest - budget },
        closest,
      });
    }
    if (req.limits.maxNewTowers !== null) {
      const relaxed = frontierAt(unlimited, fullPrepared, fullCombos, req.target, budget);
      if (relaxed.length) {
        const needed = Math.min(...relaxed.map((p) => p.towers));
        return finish({
          kind: 'unreachable',
          target: req.target,
          reason: { kind: 'towers', needed },
          closest,
        });
      }
    }
    return finish({
      kind: 'unreachable',
      target: req.target,
      reason: popsShortfall(ctx, req.target),
      closest,
    });
  }

  if (budget !== null) {
    const d = maxDegreeWithin(ctx, prepared, cs, budget);
    if (d === 0) return finish({ kind: 'nothing-affordable', needed: minFixed });
    const frontier = routesAt(d, budget);
    if (frontier.length) return finish(pack(d, frontier));
    return finish({ kind: 'nothing-affordable', needed: minFixed });
  }

  // Neither budget nor target: a short price list.
  const now = frontierAt(ctx, prepared, cs, 1, null);
  const start = now.length
    ? Math.max(...now.filter((p) => p.cashHi === Math.min(...now.map((q) => q.cashHi))).map((p) => p.degree))
    : 1;
  const degrees = new Set<number>([start]);
  for (let d = Math.ceil((start + 1) / 10) * 10; d <= 100; d += 10) degrees.add(d);
  const rows: PriceRow[] = [];
  for (const d of [...degrees].sort((a, b) => a - b)) {
    const routes = routesAt(d, null);
    rows.push({
      degree: d,
      easy: routes.length ? pick(routes, easyOrder) : null,
      cheapest: routes.length ? pick(routes, cheapestOrder) : null,
      popsNeeded: routes.length ? null : popsShortfallAmount(ctx, d),
    });
  }
  return finish({ kind: 'explore', rows });
}

function closestWithin(
  ctx: Context,
  prepared: Prepared[],
  cs: Combo[],
  budget: number,
  counter: { rejected: number },
): Route | null {
  const d = maxDegreeWithin(ctx, prepared, cs, budget);
  if (d === 0) return null;
  const routes = finalize(ctx, prepared, frontierAt(ctx, prepared, cs, d, budget), d, counter);
  return routes.length ? pick(routes, cheapestOrder) : null;
}

/** Pops needed on top of maxed cash, extra T5s and totems; null if pops cannot close the gap. */
function popsShortfallAmount(ctx: Context, degree: number): number | null {
  const rules = r(ctx.profile);
  const g = ctx.req.game;
  const extras = Math.min(
    rules.maxPowerFromTier5Count,
    rules.tier5TowersMultByX * (ctx.E0 + (ctx.extraPath ? Math.max(0, g.extraT5Allowance - ctx.E0) : 0)),
  );
  const totems = rules.totemPower * (ctx.T0 + (g.geraldo ? g.totemStock : 0));
  const rest = powerForDegree(ctx.profile, degree) - rules.maxPowerFromMoneySpent - extras - totems;
  if (rest > rules.maxPowerFromPops) return null;
  return Math.max(0, rest * rules.popsOverX - ctx.damage0);
}

function popsShortfall(ctx: Context, degree: number): Shortfall {
  const n = popsShortfallAmount(ctx, degree);
  return n === null ? { kind: 'impossible' } : { kind: 'pops', needed: n };
}
