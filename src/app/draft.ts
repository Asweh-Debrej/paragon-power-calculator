import { pathKey, type Path } from '../domain/paths';
import type { PlanAction, Recipe } from '../domain/recipe';
import type { TowerGroup } from '../domain/setup';

/**
 * Edits to a proposed recipe, kept apart from the workspace until the player records the plan.
 * Only quantities, sacrifice paths and optional lines change here; the slider is recomputed by
 * `compensateSlider` in the domain, which replays every candidate through the forward calculator.
 */

export type LineEdit =
  | { kind: 'count'; index: number; count: number }
  | { kind: 'path'; index: number; path: Path }
  | { kind: 'remove'; index: number };

export interface LineLimits {
  /** Smallest count a stepper offers (removing the line is a separate action). */
  min: number;
  /** Largest count, or null for no fixed maximum (the forward check still applies limits). */
  max: number | null;
  /** The line may change its crosspath (new sacrifice towers only). */
  path: boolean;
  /** The line may be dropped. Required T5s may not. */
  removable: boolean;
}

/** What may change on a recipe line. Everything not listed is fixed. */
export function lineLimits(
  a: PlanAction,
  towers: readonly TowerGroup[],
  totemStock: number,
): LineLimits | null {
  switch (a.kind) {
    case 'buy':
      if (a.role === 'required') return null;
      return { min: 1, max: null, path: a.role === 'sacrifice', removable: true };
    case 'upgrade': {
      if (a.role === 'required') return null;
      const owned = towers.find((g) => g.id === a.groupId)?.count ?? a.count;
      return { min: 1, max: owned, path: false, removable: true };
    }
    case 'totems':
      return { min: 1, max: Math.max(1, totemStock), path: false, removable: true };
    default:
      return null;
  }
}

const withoutSlider = (r: Recipe): PlanAction[] => r.actions.filter((a) => a.kind !== 'slider');

/** Identical new purchases share one line, so a path change can merge two lines. */
function mergeBuys(actions: PlanAction[]): PlanAction[] {
  const out: PlanAction[] = [];
  for (const a of actions) {
    if (a.kind === 'buy') {
      const same = out.findIndex(
        (b) => b.kind === 'buy' && b.role === a.role && pathKey(b.path) === pathKey(a.path),
      );
      if (same >= 0) {
        const b = out[same] as Extract<PlanAction, { kind: 'buy' }>;
        out[same] = { ...b, count: b.count + a.count };
        continue;
      }
    }
    out.push(a);
  }
  return out;
}

/** Applies one edit. The returned recipe has no slider: compensation sets it. Invalid edits are ignored. */
export function editRecipe(recipe: Recipe, edit: LineEdit): Recipe {
  const actions = withoutSlider(recipe);
  const a = actions[edit.index];
  if (!a) return { actions };
  if (edit.kind === 'remove') return { actions: actions.filter((_, i) => i !== edit.index) };
  if (edit.kind === 'count') {
    if (!Number.isInteger(edit.count) || edit.count < 1) return { actions };
    if (a.kind === 'buy' || a.kind === 'upgrade' || a.kind === 'totems')
      actions[edit.index] = { ...a, count: edit.count };
    return { actions };
  }
  if (a.kind !== 'buy' || a.role !== 'sacrifice') return { actions };
  actions[edit.index] = { ...a, path: edit.path };
  return { actions: mergeBuys(actions) };
}

const actionKey = (a: PlanAction): string =>
  a.kind === 'buy'
    ? `b${a.role}${pathKey(a.path)}x${a.count}`
    : a.kind === 'upgrade'
      ? `u${a.groupId}${pathKey(a.from)}${pathKey(a.to)}x${a.count}`
      : a.kind === 'totems'
        ? `t${a.count}`
        : a.kind === 'pops'
          ? `p${a.amount}`
          : `s${a.amount}`;

/** Same purchases, ignoring the slider (which is always derived). */
export const sameLines = (a: Recipe, b: Recipe): boolean =>
  withoutSlider(a).map(actionKey).join() === withoutSlider(b).map(actionKey).join();

export const sliderOf = (r: Recipe): number =>
  r.actions.reduce((s, a) => (a.kind === 'slider' ? s + a.amount : s), 0);

export const placementsOf = (r: Recipe): number =>
  r.actions.reduce((n, a) => (a.kind === 'buy' ? n + a.count : n), 0);
