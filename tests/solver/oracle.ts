/**
 * Brute-force reference for small problems. Uses only domain functions (applyRecipe, analyzeSetup,
 * evaluate), never solver internals, so it independently checks the DP and the inverse slider math.
 */
import type { Profile } from '../../src/data';
import {
  canUpgrade,
  ORDINARY_PATHS,
  parsePathKey,
  pathKey,
  tierCount,
  type Lane,
  type Path,
} from '../../src/domain/paths';
import { evaluate, LOW } from '../../src/domain/power';
import { towerCost } from '../../src/domain/prices';
import { applyRecipe, recipeCost, type PlanAction, type Recipe } from '../../src/domain/recipe';
import { analyzeSetup, cheapestT5, sliderMax } from '../../src/domain/setup';
import type { SolveRequest } from '../../src/solver/search';

export interface Candidate {
  cash: number;
  towers: number;
  pops: number;
  totems: number;
  clicks: number;
  degree: number;
}

function multisets<T>(items: T[], max: number): T[][] {
  const out: T[][] = [[]];
  const rec = (start: number, cur: T[]) => {
    if (cur.length === max) return;
    for (let i = start; i < items.length; i++) {
      const next = [...cur, items[i]!];
      out.push(next);
      rec(i, next);
    }
  };
  rec(0, []);
  return out;
}

function product<T>(lists: T[][]): T[][] {
  return lists.reduce<T[][]>((acc, l) => acc.flatMap((a) => l.map((x) => [...a, x])), [[]]);
}

/** Enumerates every composition (without slider/pops), then sizes slider and pops by binary search. */
export function enumerate(
  profile: Profile,
  req: SolveRequest,
  mode: { target: number } | { budget: number },
): Candidate[] {
  const base = analyzeSetup(profile, req.familyId, req.setup, req.game);
  const table = base.table;
  const maxNew = req.limits.maxNewTowers ?? 3;
  const allowed = (req.limits.allowedPaths ?? []).map((k) => parsePathKey(k)!);

  // Cover choices per missing lane.
  const towersExpanded = req.setup.towers.flatMap((g) =>
    Array.from({ length: g.count }, (_, i) => ({ g, i })),
  );
  const coverLists: ({ kind: 'buy'; lane: Lane } | { kind: 'up'; lane: Lane; t: number })[][] =
    base.missing.map((lane) => [
      { kind: 'buy', lane } as const,
      ...towersExpanded
        .map((t, idx) => ({ t, idx }))
        .filter(({ t }) => !t.g.path.includes(5) && t.g.path.every((x, i) => i === lane || x <= 2))
        .map(({ idx }) => ({ kind: 'up', lane, t: idx }) as const),
    ]);
  const ordinaryTowers = towersExpanded.map((t, idx) => ({ ...t, idx })).filter((t) => !t.g.path.includes(5));

  const out: Candidate[] = [];
  const eMax = Math.max(0, req.game.extraT5Allowance - base.extraT5);
  const tMax = req.game.geraldo ? req.game.totemStock : 0;
  for (const cover of product(coverLists)) {
    const usedIdx = cover.filter((c) => c.kind === 'up').map((c) => (c as { t: number }).t);
    if (new Set(usedIdx).size !== usedIdx.length) continue;
    const free = ordinaryTowers.filter((t) => !usedIdx.includes(t.idx));
    const upgradeLists = free.map((t) => [
      null,
      ...ORDINARY_PATHS.filter((p) => pathKey(p) !== pathKey(t.g.path) && canUpgrade(t.g.path, p)),
    ]);
    for (const ups of product<Path | null>(upgradeLists)) {
      for (let e = 0; e <= eMax; e++) {
        for (let tt = 0; tt <= tMax; tt++) {
          const coverBuys = cover.filter((c) => c.kind === 'buy').length;
          if (coverBuys + e > maxNew) continue;
          for (const news of multisets(allowed, Math.max(0, maxNew - coverBuys - e))) {
            const actions: PlanAction[] = [];
            for (const c of cover) {
              if (c.kind === 'buy')
                actions.push({ kind: 'buy', path: cheapestT5(c.lane), count: 1, role: 'required' });
              else {
                const t = towersExpanded[c.t]!;
                const to = [...t.g.path] as [number, number, number];
                to[c.lane] = 5;
                actions.push({
                  kind: 'upgrade',
                  groupId: t.g.id,
                  from: t.g.path,
                  to,
                  count: 1,
                  role: 'required',
                });
              }
            }
            if (e > 0) {
              const cheapest = ([0, 1, 2] as Lane[])
                .map(cheapestT5)
                .sort((a, b) => towerCost(table, a).hi - towerCost(table, b).hi)[0]!;
              actions.push({ kind: 'buy', path: cheapest, count: e, role: 'extraT5' });
            }
            ups.forEach((to, k) => {
              if (to)
                actions.push({
                  kind: 'upgrade',
                  groupId: free[k]!.g.id,
                  from: free[k]!.g.path,
                  to,
                  count: 1,
                  role: 'sacrifice',
                });
            });
            for (const p of news) actions.push({ kind: 'buy', path: p, count: 1, role: 'sacrifice' });
            if (tt > 0) actions.push({ kind: 'totems', count: tt });
            const clicks = actions.reduce(
              (s, a) =>
                s +
                (a.kind === 'buy'
                  ? tierCount(a.path) * a.count
                  : a.kind === 'upgrade'
                    ? (tierCount(a.to) - tierCount(a.from)) * a.count
                    : 0),
              0,
            );
            const towers = actions.reduce((s, a) => s + (a.kind === 'buy' ? a.count : 0), 0);
            sized(profile, req, { actions }, mode, (slider, pops, degree) => {
              const full: Recipe = {
                actions: [
                  ...actions,
                  ...(pops ? [{ kind: 'pops' as const, amount: pops }] : []),
                  ...(slider ? [{ kind: 'slider' as const, amount: slider }] : []),
                ],
              };
              const cash = recipeCost(table, full).total.hi;
              if ('budget' in mode && cash > mode.budget) return;
              out.push({ cash, towers, pops, totems: tt, clicks, degree });
            });
          }
        }
      }
    }
  }
  return out;
}

function degreeOf(profile: Profile, req: SolveRequest, recipe: Recipe): number {
  const t = analyzeSetup(profile, req.familyId, req.setup, req.game).table;
  const applied = applyRecipe(t, req.setup, req.game, recipe, { future: true, totalBound: 'lo' });
  const a = analyzeSetup(profile, req.familyId, applied.setup, applied.game);
  if (a.missing.length || a.issues.some((i) => i.severity === 'error')) return 0;
  return evaluate(profile, a.powerInput, LOW).degree;
}

/** Smallest x in [0, hi] with ok(x), or null. ok must be monotone. */
function lowest(hi: number, ok: (x: number) => boolean): number | null {
  if (!ok(hi)) return null;
  let lo = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (ok(mid)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

function sized(
  profile: Profile,
  req: SolveRequest,
  recipe: Recipe,
  mode: { target: number } | { budget: number },
  emit: (slider: number, pops: number, degree: number) => void,
) {
  const table = analyzeSetup(profile, req.familyId, req.setup, req.game).table;
  const max = sliderMax(profile, table.paragon);
  const allowedPops = req.limits.extraPops;
  const deg = (slider: number, pops: number) =>
    degreeOf(profile, req, {
      actions: [
        ...recipe.actions,
        ...(pops ? [{ kind: 'pops' as const, amount: pops }] : []),
        ...(slider ? [{ kind: 'slider' as const, amount: slider }] : []),
      ],
    });
  if ('target' in mode) {
    const t = mode.target;
    const s0 = lowest(max, (s) => deg(s, 0) >= t);
    if (s0 !== null) emit(s0, 0, deg(s0, 0));
    if (allowedPops > 0) {
      const p0 = lowest(allowedPops, (p) => deg(0, p) >= t);
      if (p0 !== null) emit(0, p0, deg(0, p0));
      const s1 = lowest(max, (s) => deg(s, allowedPops) >= t);
      if (s1 !== null) {
        const p1 = lowest(allowedPops, (p) => deg(s1, p) >= t)!;
        emit(s1, p1, deg(s1, p1));
      }
    }
  } else {
    const spent = recipeCost(table, recipe).total.hi;
    const room = Math.min(max, mode.budget - spent);
    if (room < 0) return;
    emit(room, allowedPops, deg(room, allowedPops));
  }
}
