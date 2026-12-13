import type { Profile } from '../data/profile';
import { NOT_UNDOABLE, reduce, type Command } from './commands';
import type { Workspace } from './schema';

const HISTORY_LIMIT = 100;
const COALESCE_MS = 1200;

export interface StoreState {
  workspace: Workspace;
  canUndo: boolean;
  canRedo: boolean;
  /** Short description of the last change, for an undo hint. */
  lastLabel: string | null;
  /** Increments on every labelled change, so the same label twice still shows a hint. */
  labelSeq: number;
}

export interface Store {
  getState(): StoreState;
  subscribe(listener: () => void): () => void;
  /** `coalesce` merges rapid edits of the same field into one undo step. */
  dispatch(command: Command, opts?: { coalesce?: string; label?: string }): void;
  undo(): void;
  redo(): void;
  /** Replace everything without history (initial load). */
  replace(workspace: Workspace): void;
}

export function createStore(profile: Profile, initial: Workspace, now: () => number = Date.now): Store {
  let workspace = initial;
  let past: Workspace[] = [];
  let future: Workspace[] = [];
  let lastCoalesce: { key: string; at: number } | null = null;
  let lastLabel: string | null = null;
  let labelSeq = 0;
  let snapshot: StoreState = make();
  const listeners = new Set<() => void>();

  function make(): StoreState {
    return { workspace, canUndo: past.length > 0, canRedo: future.length > 0, lastLabel, labelSeq };
  }
  function emit() {
    snapshot = make();
    for (const l of listeners) l();
  }

  return {
    getState: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispatch(command, opts = {}) {
      const next = reduce(profile, workspace, command);
      if (next === workspace) return;
      if (!NOT_UNDOABLE.has(command.type)) {
        const t = now();
        const merge =
          opts.coalesce &&
          lastCoalesce &&
          lastCoalesce.key === opts.coalesce &&
          t - lastCoalesce.at < COALESCE_MS;
        if (!merge) {
          past = [...past, workspace].slice(-HISTORY_LIMIT);
        }
        future = [];
        lastCoalesce = opts.coalesce ? { key: opts.coalesce, at: t } : null;
        lastLabel = opts.label ?? null;
        if (opts.label) labelSeq++;
      }
      workspace = next;
      emit();
    },
    undo() {
      const prev = past.at(-1);
      if (!prev) return;
      past = past.slice(0, -1);
      future = [workspace, ...future];
      // Restores the Paragon the change was made on, so the effect is visible.
      workspace = prev;
      lastCoalesce = null;
      lastLabel = null;
      emit();
    },
    redo() {
      const next = future[0];
      if (!next) return;
      future = future.slice(1);
      past = [...past, workspace];
      workspace = next;
      lastCoalesce = null;
      lastLabel = null;
      emit();
    },
    replace(w) {
      workspace = w;
      past = [];
      future = [];
      lastCoalesce = null;
      lastLabel = null;
      emit();
    },
  };
}
