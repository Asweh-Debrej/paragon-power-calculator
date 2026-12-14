import type { Profile } from '../data/profile';
import { defaultFamily, defaultWorkspace, type Workspace } from '../app/schema';
import type { TowerGroup } from '../domain/setup';

/**
 * Development-only fixtures, loaded with ?scenario=<name>. Never bundled into production
 * (the import is behind import.meta.env.DEV) and never saved to storage.
 */
const t5s = (): TowerGroup[] => [
  { id: 's1', path: [5, 0, 0], count: 1, paid: null },
  { id: 's2', path: [0, 5, 0], count: 1, paid: null },
  { id: 's3', path: [0, 0, 5], count: 1, paid: null },
];

type Build = (w: Workspace) => Workspace;
const withFamily = (
  w: Workspace,
  towers: TowerGroup[],
  extra: Partial<ReturnType<typeof defaultFamily>['setup']> = {},
  plan = {},
) => {
  const f = defaultFamily();
  return {
    ...w,
    families: {
      ...w.families,
      [w.active]: { setup: { ...f.setup, towers, ...extra }, plan: { ...f.plan, ...plan } },
    },
  };
};

const SCENARIOS: Record<string, Build> = {
  empty: (w) => w,
  'no-t5s': (w) => withFamily(w, []),
  owned: (w) => withFamily(w, t5s()),
  partial: (w) => withFamily(w, [t5s()[0]!, { id: 's9', path: [0, 2, 4], count: 2, paid: null }]),
  'high-damage': (w) => withFamily(w, t5s(), { pops: 18_000_000 }),
  d100: (w) =>
    withFamily(
      { ...w, game: { ...w.game, extraT5Allowance: 9 } },
      t5s(),
      { pops: 22_000_000 },
      { target: 100 },
    ),
  'no-afford': (w) => withFamily({ ...w, game: { ...w.game, budget: 100_000 } }, t5s()),
  banned: (w) => withFamily(w, t5s(), {}, { bans: ['0-4', '2-3'], target: 20 }),
  'long-recipe': (w) =>
    withFamily(
      {
        ...w,
        active: 'MonkeyAce',
        game: { ...w.game, budget: 5_000_000, geraldo: true, totemStock: 2, extraT5Allowance: 3 },
      },
      [
        ...t5s(),
        ...[
          [0, 2, 3],
          [2, 0, 3],
          [0, 0, 2],
          [1, 0, 0],
          [4, 0, 2],
          [0, 1, 4],
        ].map((p, i) => ({
          id: `l${i}`,
          path: p as unknown as TowerGroup['path'],
          count: 2 + i,
          paid: null,
        })),
      ],
      { pops: 4_000_000 },
      { preference: 'cheapest' as const },
    ),
  'slow-search': (w) => withFamily(w, t5s(), {}, { target: 40 }),
};

export function applyDevScenario(
  profile: Profile,
  current: Workspace,
): { workspace: Workspace; delayMs?: number } | null {
  const name = new URLSearchParams(location.search).get('scenario');
  if (!name) return null;
  const build = SCENARIOS[name];
  if (!build) return null;
  const base = defaultWorkspace(profile.id);
  void current;
  return { workspace: build(base), delayMs: name === 'slow-search' ? 3000 : undefined };
}

/** Runs before loading saved data, so recovery from corrupt storage can be exercised. */
export function prepareDevStorage() {
  if (new URLSearchParams(location.search).get('scenario') === 'broken-storage')
    localStorage.setItem('paragon-planner/v1', '{"schema":1,"workspace":{broken');
}
