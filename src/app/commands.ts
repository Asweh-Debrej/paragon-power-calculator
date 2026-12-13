import type { FamilyId, Profile } from '../data/profile';
import { pathKey, t5Lane, type Lane, type Path } from '../domain/paths';
import { priceTable } from '../domain/prices';
import { applyRecipe, type Recipe } from '../domain/recipe';
import { cheapestT5, type FamilySetup, type GameContext, type TowerGroup } from '../domain/setup';
import { defaultFamily, defaultWorkspace, familyState, type PlanPrefs, type Workspace } from './schema';

/** Every state change is one of these. Pure, atomic and undoable. */
export type Command =
  | { type: 'selectFamily'; id: FamilyId }
  | { type: 'setGame'; patch: Partial<GameContext> }
  | { type: 'setSetup'; patch: Partial<Omit<FamilySetup, 'towers'>> }
  | { type: 'addTower'; path: Path; count: number; paid?: number | null }
  | { type: 'updateTower'; id: string; patch: Partial<Omit<TowerGroup, 'id'>> }
  | { type: 'removeTower'; id: string }
  | { type: 'ownAllT5s' }
  | { type: 'toggleT5'; lane: Lane }
  | { type: 'setPlan'; patch: Partial<PlanPrefs> }
  | { type: 'applyRoute'; recipe: Recipe }
  | { type: 'resetFamily' }
  | { type: 'resetAll' };

function withFamily(w: Workspace, f: (s: FamilySetup) => FamilySetup): Workspace {
  const fam = familyState(w);
  return { ...w, families: { ...w.families, [w.active]: { ...fam, setup: f(fam.setup) } } };
}

function mergeInto(towers: TowerGroup[], add: TowerGroup): TowerGroup[] {
  const same = towers.find(
    (g) => g.id !== add.id && pathKey(g.path) === pathKey(add.path) && g.paid === add.paid,
  );
  if (!same) return towers;
  return towers
    .filter((g) => g.id !== add.id)
    .map((g) => (g === same ? { ...g, count: g.count + add.count } : g));
}

export function reduce(profile: Profile, w: Workspace, c: Command): Workspace {
  switch (c.type) {
    case 'selectFamily':
      return w.active === c.id ? w : { ...w, active: c.id };
    case 'setGame':
      return { ...w, game: { ...w.game, ...c.patch } };
    case 'setSetup':
      return withFamily(w, (s) => ({ ...s, ...c.patch }));
    case 'addTower': {
      const id = `t${w.seq + 1}`;
      const next = withFamily({ ...w, seq: w.seq + 1 }, (s) => {
        const add: TowerGroup = { id, path: c.path, count: c.count, paid: c.paid ?? null };
        const merged = mergeInto([...s.towers, add], add);
        return { ...s, towers: merged };
      });
      return next;
    }
    case 'updateTower':
      return withFamily(w, (s) => {
        const updated = s.towers.map((g) => (g.id === c.id ? { ...g, ...c.patch } : g));
        const self = updated.find((g) => g.id === c.id);
        return { ...s, towers: self ? mergeInto(updated, self) : updated };
      });
    case 'removeTower':
      return withFamily(w, (s) => ({ ...s, towers: s.towers.filter((g) => g.id !== c.id) }));
    case 'ownAllT5s': {
      let seq = w.seq;
      const next = withFamily(w, (s) => {
        if (s.accounting === 'total') return { ...s, total: { ...s.total, t5Owned: [true, true, true] } };
        const have = new Set(s.towers.map((g) => t5Lane(g.path)).filter((l) => l !== null));
        const add = ([0, 1, 2] as Lane[])
          .filter((l) => !have.has(l))
          .map((l) => ({ id: `t${++seq}`, path: cheapestT5(l), count: 1, paid: null }));
        return { ...s, towers: [...s.towers, ...add] };
      });
      return { ...next, seq };
    }
    case 'toggleT5': {
      let seq = w.seq;
      const next = withFamily(w, (s) => {
        if (s.accounting === 'total') {
          const t5Owned = [...s.total.t5Owned] as [boolean, boolean, boolean];
          t5Owned[c.lane] = !t5Owned[c.lane];
          return { ...s, total: { ...s.total, t5Owned } };
        }
        const onLane = s.towers.filter((g) => t5Lane(g.path) === c.lane);
        if (onLane.length) return { ...s, towers: s.towers.filter((g) => t5Lane(g.path) !== c.lane) };
        return {
          ...s,
          towers: [...s.towers, { id: `t${++seq}`, path: cheapestT5(c.lane), count: 1, paid: null }],
        };
      });
      return { ...next, seq };
    }
    case 'setPlan': {
      const fam = familyState(w);
      return { ...w, families: { ...w.families, [w.active]: { ...fam, plan: { ...fam.plan, ...c.patch } } } };
    }
    case 'applyRoute': {
      const fam = familyState(w);
      const family = profile.families.find((f) => f.id === w.active)!;
      const table = priceTable(profile, family, w.game.difficulty);
      let seq = w.seq;
      const applied = applyRecipe(table, fam.setup, w.game, c.recipe, {
        future: false,
        totalBound: 'hi',
        newId: () => `t${++seq}`,
      });
      return {
        ...w,
        seq,
        game: applied.game,
        families: {
          ...w.families,
          [w.active]: { ...fam, setup: applied.setup, plan: { ...fam.plan, towerCap: null } },
        },
      };
    }
    case 'resetFamily':
      return { ...w, families: { ...w.families, [w.active]: defaultFamily() } };
    case 'resetAll':
      return { ...defaultWorkspace(w.profileId), active: w.active };
  }
}

/** Commands that do not create an undo step on their own. */
export const NOT_UNDOABLE = new Set<Command['type']>(['selectFamily']);
