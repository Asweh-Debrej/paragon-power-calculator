import { describe, expect, it } from 'vitest';
import { createStore } from '../../src/app/store';
import { defaultFamily, defaultWorkspace, familyState } from '../../src/app/schema';
import { t5Lane } from '../../src/domain/paths';
import { derive } from '../../src/app/request';
import { solve } from '../../src/solver/search';
import { profile } from '../helpers';

const fresh = () => createStore(profile, defaultWorkspace(profile.id), () => 0);

describe('store and commands', () => {
  it('coalesces rapid edits of one field into one undo step', () => {
    let t = 0;
    const store = createStore(profile, defaultWorkspace(profile.id), () => t);
    for (const v of [1, 15, 150, 1500]) {
      store.dispatch({ type: 'setSetup', patch: { pops: v } }, { coalesce: 'pops' });
      t += 100;
    }
    expect(familyState(store.getState().workspace).setup.pops).toBe(1500);
    store.undo();
    expect(familyState(store.getState().workspace).setup.pops).toBeNull();
    store.redo();
    expect(familyState(store.getState().workspace).setup.pops).toBe(1500);
  });

  it('A08: applying a route updates towers and budget together; undo restores both', () => {
    const store = fresh();
    store.dispatch({ type: 'ownAllT5s' });
    store.dispatch({ type: 'setGame', patch: { budget: 300_000 } });
    store.dispatch({ type: 'setPlan', patch: { target: 20, preference: 'cheapest' } });
    const d = derive(profile, store.getState().workspace);
    const res = solve(profile, d.request!);
    if (res.outcome.kind !== 'routes') throw new Error('expected routes');
    const route = res.outcome.cheapest;
    const before = store.getState().workspace;
    store.dispatch({ type: 'applyRoute', recipe: route.recipe });
    const after = store.getState().workspace;
    const spent = route.cashHi - route.slider - 150_000;
    expect(after.game.budget).toBe(300_000 - spent);
    expect(familyState(after).setup.towers.length).toBeGreaterThan(3);
    // Preference and target are untouched by applying.
    expect(familyState(after).plan.target).toBe(20);
    store.undo();
    expect(store.getState().workspace).toEqual(before);
  });

  it('applying the remaining recipe after recording towers leaves only slider and Paragon', () => {
    const store = fresh();
    store.dispatch({ type: 'ownAllT5s' });
    store.dispatch({ type: 'setPlan', patch: { target: 20 } });
    const r1 = solve(profile, derive(profile, store.getState().workspace).request!);
    if (r1.outcome.kind !== 'routes') throw new Error();
    store.dispatch({ type: 'applyRoute', recipe: r1.outcome.cheapest.recipe });
    const r2 = solve(profile, derive(profile, store.getState().workspace).request!);
    if (r2.outcome.kind !== 'routes') throw new Error();
    // No double spending: the towers already placed are not bought again.
    expect(r2.outcome.cheapest.recipe.actions.every((a) => a.kind === 'slider')).toBe(true);
    expect(r2.outcome.cheapest.cashHi).toBeLessThanOrEqual(
      r1.outcome.cheapest.cashHi - (r1.outcome.cheapest.cashHi - r1.outcome.cheapest.slider - 150_000),
    );
  });

  it('A12: families keep their own inventory; shared resources stay shared', () => {
    const store = fresh();
    store.dispatch({ type: 'ownAllT5s' });
    store.dispatch({ type: 'setSetup', patch: { pops: 1_000_000 } });
    store.dispatch({ type: 'setGame', patch: { budget: 500_000 } });
    store.dispatch({ type: 'selectFamily', id: 'MonkeyAce' });
    const ace = familyState(store.getState().workspace);
    expect(ace.setup).toEqual(defaultFamily().setup);
    expect(ace.setup.pops).toBeNull();
    expect(store.getState().workspace.game.budget).toBe(500_000);
    store.dispatch({ type: 'selectFamily', id: 'DartMonkey' });
    expect(familyState(store.getState().workspace).setup.pops).toBe(1_000_000);
  });

  it('A06: switching accounting keeps both sides and never sums them', () => {
    const store = fresh();
    store.dispatch({ type: 'ownAllT5s' });
    store.dispatch({ type: 'addTower', path: [0, 0, 0], count: 50 });
    store.dispatch({
      type: 'setSetup',
      patch: { accounting: 'total', total: { cash: 10_000, t5Owned: [true, true, true], extraT5: 0 } },
    });
    expect(derive(profile, store.getState().workspace).analysis.ordinaryCash.hi).toBe(10_000);
    store.dispatch({ type: 'setSetup', patch: { accounting: 'itemized' } });
    const w = store.getState().workspace;
    expect(familyState(w).setup.towers).toHaveLength(4);
    expect(derive(profile, w).analysis.ordinaryCash.hi).toBe(10_000);
  });

  it('groups identical towers when adding or editing', () => {
    const store = fresh();
    const sacrifices = () =>
      familyState(store.getState().workspace).setup.towers.filter((t) => t5Lane(t.path) === null);
    store.dispatch({ type: 'addTower', path: [0, 2, 4], count: 2 });
    store.dispatch({ type: 'addTower', path: [0, 2, 4], count: 3 });
    store.dispatch({ type: 'addTower', path: [0, 2, 3], count: 1 });
    expect(sacrifices().map((t) => t.count)).toEqual([5, 1]);
    store.dispatch({ type: 'updateTower', id: sacrifices()[1]!.id, patch: { path: [0, 2, 4] } });
    expect(sacrifices().map((t) => t.count)).toEqual([6]);
  });

  it('a new Paragon starts with its three T5s built, and one can be marked as not built', () => {
    const store = fresh();
    const lanes = () =>
      familyState(store.getState().workspace)
        .setup.towers.map((t) => t5Lane(t.path))
        .sort();
    expect(lanes()).toEqual([0, 1, 2]);
    expect(derive(profile, store.getState().workspace).analysis.missing).toEqual([]);
    store.dispatch({ type: 'toggleT5', lane: 1 });
    expect(lanes()).toEqual([0, 2]);
    expect(derive(profile, store.getState().workspace).analysis.missing).toEqual([1]);
    store.dispatch({ type: 'ownAllT5s' });
    expect(lanes()).toEqual([0, 1, 2]);
  });

  it('reset is one undoable step', () => {
    const store = fresh();
    store.dispatch({ type: 'addTower', path: [0, 2, 4], count: 2 });
    store.dispatch({ type: 'resetAll' });
    expect(familyState(store.getState().workspace).setup).toEqual(defaultFamily().setup);
    store.undo();
    expect(familyState(store.getState().workspace).setup.towers).toHaveLength(4);
  });
});
