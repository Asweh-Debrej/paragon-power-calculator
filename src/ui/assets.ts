import type { FamilyId } from '../data/profile';
import type { Path } from '../domain/paths';
import { mainLane } from '../domain/paths';

// Only files that exist are bundled; missing icons fall back to text in <GameIcon>.
const urls = import.meta.glob('../assets/icons/**/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
const at = (rel: string): string | null => urls[`../assets/icons/${rel}`] ?? null;

export const paragonIcon = (f: FamilyId) => at(`${f}/paragon.webp`);
export const baseIcon = (f: FamilyId) => at(`${f}/base.webp`);
export const upgradeIcon = (f: FamilyId, lane: number, tier: number) => at(`${f}/${lane}-${tier}.webp`);
export const totemIcon = () => at('totem.webp');

/** The icon players recognise for a tower: its highest upgrade on the main path, or the base tower. */
export function towerIcon(f: FamilyId, p: Path): string | null {
  const lane = mainLane(p);
  return lane === null ? baseIcon(f) : upgradeIcon(f, lane, p[lane]!);
}

export const iconCount = () => Object.keys(urls).length;
