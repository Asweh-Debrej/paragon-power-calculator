/**
 * Theme preference: follows the system until the player picks one, then persists the choice.
 * Stored under its own key, apart from the workspace, so changing theme never touches inputs and
 * the pre-paint script in index.html can read it without parsing the workspace.
 * Keep THEME_KEY in sync with that script (tests/unit/theme.test.ts checks it).
 */
import type { StorageLike } from './persistence';

export const THEME_KEY = 'paragon-planner/theme';
export type Theme = 'light' | 'dark';
export type ThemeChoice = Theme | 'system';

export interface ThemeState {
  choice: ThemeChoice;
  theme: Theme;
}

/**
 * The theme the build-time prerender uses. Hydration starts from it (useSyncExternalStore's
 * server snapshot) and React then moves to the visitor's actual theme, so the theme-dependent
 * controls never mismatch the prerendered markup.
 */
export const PRERENDER_THEME: ThemeState = { choice: 'system', theme: 'light' };

interface MediaLike {
  matches: boolean;
  addEventListener(type: 'change', l: () => void): void;
  removeEventListener(type: 'change', l: () => void): void;
}

export function readChoice(storage: StorageLike | null): ThemeChoice {
  try {
    const v = storage?.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export const resolveTheme = (choice: ThemeChoice, prefersDark: boolean): Theme =>
  choice === 'system' ? (prefersDark ? 'dark' : 'light') : choice;

export function createThemeController(
  storage: StorageLike | null,
  media: MediaLike | null,
  apply: (t: Theme) => void,
) {
  let choice = readChoice(storage);
  let state: ThemeState = { choice, theme: resolveTheme(choice, media?.matches ?? false) };
  const listeners = new Set<() => void>();
  const update = () => {
    const next = { choice, theme: resolveTheme(choice, media?.matches ?? false) };
    if (next.choice === state.choice && next.theme === state.theme) return;
    state = next;
    apply(state.theme);
    for (const l of listeners) l();
  };
  media?.addEventListener('change', update);
  apply(state.theme);
  return {
    getState: () => state,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    set(next: ThemeChoice) {
      choice = next;
      try {
        if (next === 'system') storage?.removeItem?.(THEME_KEY);
        else storage?.setItem(THEME_KEY, next);
      } catch {
        // Saving is optional: the theme still applies for this tab.
      }
      update();
    },
    dispose() {
      media?.removeEventListener('change', update);
    },
  };
}

export type ThemeController = ReturnType<typeof createThemeController>;
