import { requireProfile, type FamilyId } from '../src/data';
import type { Path } from '../src/domain/paths';
import { emptySetup, type FamilySetup, type GameContext, type TowerGroup } from '../src/domain/setup';

export const profile = requireProfile();

export function game(over: Partial<GameContext> = {}): GameContext {
  return {
    difficulty: 'medium',
    coop: false,
    players: 1,
    extraT5Allowance: 0,
    geraldo: false,
    placedTotems: 0,
    totemStock: 0,
    budget: null,
    ...over,
  };
}

let seq = 0;
export const group = (path: Path, count = 1, paid: number | null = null): TowerGroup => ({
  id: `g${++seq}`,
  path,
  count,
  paid,
});

export function setup(over: Partial<FamilySetup> = {}): FamilySetup {
  return { ...emptySetup(), ...over };
}

export const threeT5s = (): TowerGroup[] => [group([5, 0, 0]), group([0, 5, 0]), group([0, 0, 5])];

export const DART: FamilyId = 'DartMonkey';
