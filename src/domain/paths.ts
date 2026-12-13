/** Crosspath rules. A path is [top, middle, bottom] tiers. */
export type Path = readonly [number, number, number];
export type Lane = 0 | 1 | 2;

export const LANES: readonly Lane[] = [0, 1, 2];
export const LANE_NAMES = ['Top', 'Middle', 'Bottom'] as const;

export const pathKey = (p: Path): string => `${p[0]}${p[1]}${p[2]}`;
export const formatPath = (p: Path): string => `${p[0]}-${p[1]}-${p[2]}`;

export function parsePathKey(key: string): Path | null {
  if (!/^[0-5]{3}$/.test(key)) return null;
  const p: Path = [Number(key[0]), Number(key[1]), Number(key[2])];
  return isLegal(p) ? p : null;
}

export function isLegal(p: Path): boolean {
  if (p.length !== 3 || !p.every((t) => Number.isInteger(t) && t >= 0 && t <= 5)) return false;
  return p.filter((t) => t > 0).length <= 2 && p.filter((t) => t > 2).length <= 1;
}

export const isT5 = (p: Path): boolean => Math.max(...p) === 5;

/** The lane that holds tier 5, or null for ordinary towers. */
export function t5Lane(p: Path): Lane | null {
  const i = p.indexOf(5);
  return i < 0 ? null : (i as Lane);
}

/** Lane shown as the tower's identity: highest tier, earliest lane on ties. Null for 0-0-0. */
export function mainLane(p: Path): Lane | null {
  const max = Math.max(...p);
  return max === 0 ? null : (p.indexOf(max) as Lane);
}

export const tierCount = (p: Path): number => p[0] + p[1] + p[2];

/** True when `to` can be reached from `from` by buying upgrades only. */
export const canUpgrade = (from: Path, to: Path): boolean => from.every((t, i) => t <= to[i]!);

function enumerate(): Path[] {
  const out: Path[] = [];
  for (let a = 0; a <= 5; a++)
    for (let b = 0; b <= 5; b++)
      for (let c = 0; c <= 5; c++) {
        const p: Path = [a, b, c];
        if (isLegal(p)) out.push(p);
      }
  return out;
}

export const ALL_PATHS: readonly Path[] = enumerate();
export const ORDINARY_PATHS: readonly Path[] = ALL_PATHS.filter((p) => !isT5(p));
export const T5_PATHS: readonly Path[] = ALL_PATHS.filter(isT5);

export interface Adjustment {
  lane: Lane;
  from: number;
  to: number;
}

/**
 * Applies a tap on tier `tier` of `lane` and always returns a legal path.
 * Tapping the lane's current tier steps it down one. Raising a lane above 2 caps any
 * other lane at 2; a third nonzero lane drops the weaker of the other two.
 */
export function clickTier(p: Path, lane: Lane, tier: number): { path: Path; adjustments: Adjustment[] } {
  const next = [...p] as [number, number, number];
  next[lane] = p[lane] === tier ? tier - 1 : tier;
  const adjustments: Adjustment[] = [];
  const others = LANES.filter((l) => l !== lane);
  if (next[lane] > 2) {
    for (const l of others) {
      if (next[l] > 2) {
        adjustments.push({ lane: l, from: next[l], to: 2 });
        next[l] = 2;
      }
    }
  }
  if (next.filter((t) => t > 0).length > 2) {
    const [a, b] = others as [Lane, Lane];
    const drop = next[a] < next[b] ? a : next[b] < next[a] ? b : b;
    adjustments.push({ lane: drop, from: next[drop], to: 0 });
    next[drop] = 0;
  }
  return { path: next, adjustments };
}
