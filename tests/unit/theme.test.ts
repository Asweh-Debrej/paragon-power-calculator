import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createThemeController, readChoice, resolveTheme, THEME_KEY } from '../../src/app/theme';
import type { StorageLike } from '../../src/app/persistence';

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: StorageLike = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
  return Object.assign(storage, { data });
}

function media(matches: boolean) {
  const listeners = new Set<() => void>();
  return {
    matches,
    addEventListener: (_: 'change', l: () => void) => listeners.add(l),
    removeEventListener: (_: 'change', l: () => void) => listeners.delete(l),
    flip() {
      this.matches = !this.matches;
      for (const l of listeners) l();
    },
  };
}

describe('theme preference', () => {
  it('follows the system until the player chooses', () => {
    expect(readChoice(memory())).toBe('system');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('applies, persists and reverts to the system without touching other keys', () => {
    const store = memory({ 'paragon-planner/v1': '{"keep":true}' });
    const m = media(false);
    const apply = vi.fn();
    const c = createThemeController(store, m, apply);
    expect(apply).toHaveBeenLastCalledWith('light');
    c.set('dark');
    expect(apply).toHaveBeenLastCalledWith('dark');
    expect(store.data.get(THEME_KEY)).toBe('dark');
    m.flip(); // the system changing does not override an explicit choice
    expect(c.getState()).toEqual({ choice: 'dark', theme: 'dark' });
    c.set('system');
    expect(store.data.has(THEME_KEY)).toBe(false);
    expect(c.getState().theme).toBe('dark'); // system is dark now
    m.flip();
    expect(c.getState().theme).toBe('light');
    expect(store.data.get('paragon-planner/v1')).toBe('{"keep":true}');
  });

  it('ignores junk and keeps working when storage throws', () => {
    expect(readChoice(memory({ [THEME_KEY]: 'purple' }))).toBe('system');
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const apply = vi.fn();
    const c = createThemeController(broken, null, apply);
    c.set('dark');
    expect(c.getState().theme).toBe('dark');
    expect(apply).toHaveBeenLastCalledWith('dark');
  });

  it('the pre-paint script in index.html reads the same key', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain(`localStorage.getItem('${THEME_KEY}')`);
    expect(html).toContain('prefers-color-scheme: dark');
  });
});
