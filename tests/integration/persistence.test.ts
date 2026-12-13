import { describe, expect, it, vi } from 'vitest';
import {
  BACKUP_PREFIX,
  createSaver,
  load,
  serialize,
  STORAGE_KEY,
  type StorageLike,
} from '../../src/app/persistence';
import { defaultWorkspace, SCHEMA_VERSION } from '../../src/app/schema';
import { profile } from '../helpers';

function memory(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

describe('persistence (A10, A13)', () => {
  it('round-trips and keeps blank vs zero distinct', () => {
    const w = defaultWorkspace(profile.id);
    w.game.budget = 0;
    w.families.DartMonkey = {
      setup: {
        ...structuredClone({
          accounting: 'itemized' as const,
          towers: [],
          total: { cash: null, t5Owned: [false, false, false] as [boolean, boolean, boolean], extraT5: 0 },
          pops: null,
          income: null,
          slider: null,
        }),
      },
      plan: { target: null, preference: 'easy', towerCap: null, maxNewTowers: 0, extraPops: 0, bans: [] },
    };
    const s = memory({ [STORAGE_KEY]: serialize(w) });
    const r = load(s, profile.id);
    expect(r.notice).toBeNull();
    expect(r.workspace.game.budget).toBe(0);
    expect(r.workspace.families.DartMonkey!.plan.target).toBeNull();
    expect(r.workspace.families.DartMonkey!.plan.maxNewTowers).toBe(0);
  });

  it('backs up invalid JSON and starts fresh without erasing it', () => {
    const s = memory({ [STORAGE_KEY]: '{not json' });
    const r = load(s, profile.id, {}, 123);
    expect(r.notice).toEqual({ kind: 'corrupt', backupKey: `${BACKUP_PREFIX}123` });
    expect(s.data[`${BACKUP_PREFIX}123`]).toBe('{not json');
    expect(r.canSave).toBe(true);
  });

  it('backs up schema-invalid data (illegal path) instead of reinterpreting it', () => {
    const w = defaultWorkspace(profile.id) as unknown as Record<string, unknown>;
    const bad = {
      schema: SCHEMA_VERSION,
      workspace: {
        ...w,
        families: {
          DartMonkey: {
            setup: {
              accounting: 'itemized',
              towers: [{ id: 'x', path: [3, 3, 0], count: 1, paid: null }],
              total: { cash: null, t5Owned: [false, false, false], extraT5: 0 },
              pops: null,
              income: null,
              slider: null,
            },
            plan: {
              target: null,
              preference: 'easy',
              towerCap: null,
              maxNewTowers: null,
              extraPops: 0,
              bans: [],
            },
          },
        },
      },
    };
    const s = memory({ [STORAGE_KEY]: JSON.stringify(bad) });
    const r = load(s, profile.id, {}, 5);
    expect(r.notice?.kind).toBe('corrupt');
    expect(r.workspace.families).toEqual({});
  });

  it('refuses to overwrite data from a newer build', () => {
    const s = memory({ [STORAGE_KEY]: JSON.stringify({ schema: SCHEMA_VERSION + 1, workspace: {} }) });
    const r = load(s, profile.id);
    expect(r.notice).toEqual({ kind: 'future', version: SCHEMA_VERSION + 1 });
    expect(r.canSave).toBe(false);
  });

  it('runs explicit migrations and keeps the original as a backup', () => {
    const v1 = defaultWorkspace(profile.id);
    const old = {
      schema: SCHEMA_VERSION - 1,
      workspace: { ...v1, schema: SCHEMA_VERSION - 1, legacyBudget: 777 },
    };
    const s = memory({ [STORAGE_KEY]: JSON.stringify(old) });
    const migrations = {
      [SCHEMA_VERSION - 1]: (d: Record<string, unknown>) => {
        const { legacyBudget, ...rest } = d as Record<string, unknown> & {
          legacyBudget: number;
          game: object;
        };
        return { ...rest, schema: SCHEMA_VERSION, game: { ...(rest.game as object), budget: legacyBudget } };
      },
    };
    const r = load(s, profile.id, migrations, 9);
    expect(r.notice).toEqual({ kind: 'migrated', from: SCHEMA_VERSION - 1 });
    expect(r.workspace.game.budget).toBe(777);
    expect(s.data[`${BACKUP_PREFIX}9`]).toBeDefined();
  });

  it('a missing migration is a recoverable failure, not data loss', () => {
    const s = memory({ [STORAGE_KEY]: JSON.stringify({ schema: SCHEMA_VERSION - 1, workspace: {} }) });
    const r = load(s, profile.id, {}, 4);
    expect(r.notice?.kind).toBe('corrupt');
    expect(s.data[STORAGE_KEY]).toBeDefined();
  });

  it('unavailable storage keeps the app usable in memory', () => {
    expect(load(null, profile.id)).toMatchObject({ notice: { kind: 'unavailable' }, canSave: false });
  });

  it('reports a failed write once and keeps going', () => {
    vi.useFakeTimers();
    const onFailure = vi.fn();
    const broken: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    };
    const saver = createSaver(broken, onFailure, 10);
    saver.save(defaultWorkspace(profile.id));
    vi.advanceTimersByTime(20);
    saver.save(defaultWorkspace(profile.id));
    vi.advanceTimersByTime(20);
    expect(onFailure).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
