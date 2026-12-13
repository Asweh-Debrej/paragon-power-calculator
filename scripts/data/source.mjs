// The single place the pinned export revision is declared.
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const EXPORT = {
  repo: 'Btd6ModHelper/btd6-game-data',
  commit: 'ecbe17b39eea7218afee4963bc4129abc6da0df2',
  label: '58.1',
  committedAt: '2026-12-04',
};

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const cacheDir = () => join(ROOT, 'data', 'cache', EXPORT.commit.slice(0, 12));
export const PROFILE_ID = `btd6-${EXPORT.label}`;
export const profilePath = () => join(ROOT, 'src', 'data', 'profiles', `${PROFILE_ID}.json`);
