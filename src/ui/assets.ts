import type { FamilyId } from '../data/profile';
import type { Path } from '../domain/paths';
import { mainLane } from '../domain/paths';

// Only files that exist are bundled; missing icons fall back to text in <GameIcon>.
// no-inline: below Vite's 4 KiB limit half the icons would otherwise be base64 in the main chunk.
// site/ holds the source of the favicon and app icons, which the app itself never shows.
const urls = import.meta.glob(['../assets/icons/**/*.webp', '!../assets/icons/site/**'], {
  eager: true,
  query: '?no-inline',
  import: 'default',
}) as Record<string, string>;
const at = (rel: string): string | null => urls[`../assets/icons/${rel}`] ?? null;

/** The Paragon tower itself; its round upgrade icon until the portrait is vendored. */
export const paragonIcon = (f: FamilyId) => at(`${f}/paragon-portrait.webp`) ?? at(`${f}/paragon.webp`);
export const baseIcon = (f: FamilyId) => at(`${f}/base.webp`);
/** The round icon of one upgrade, for upgrade choices and build steps. */
export const upgradeIcon = (f: FamilyId, lane: number, tier: number) => at(`${f}/${lane}-${tier}.webp`);
export const totemIcon = () => at('totem.webp');
/** The game's cash coins, for the cash slider. */
export const cashIcon = () => at('cash.webp');

/**
 * The tower as players see it, whose look changes with every tier: the portrait for its main
 * path's tier (the wiki has no crosspath portraits), or that upgrade's icon until portraits are
 * vendored. The base tower for 0-0-0.
 */
export function towerIcon(f: FamilyId, p: Path): string | null {
  const lane = mainLane(p);
  if (lane === null) return baseIcon(f);
  const tier = p[lane]!;
  return at(`${f}/portrait-${lane}-${tier}.webp`) ?? upgradeIcon(f, lane, tier);
}

export const iconCount = () => Object.keys(urls).length;
