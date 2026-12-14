import type { SolveRequest, SolveResult } from '../solver/search';
import type { WorkerRequest, WorkerResponse } from '../solver/worker';

export interface WorkerLike {
  postMessage(msg: WorkerRequest): void;
  terminate(): void;
  onmessage: ((e: MessageEvent<WorkerResponse>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
}

export type SolverState =
  | { status: 'idle' }
  | { status: 'pending'; key: string; previous: Done | null }
  | Done
  | { status: 'error'; key: string; message: string };

export interface Done {
  status: 'done';
  key: string;
  result: SolveResult;
  ms: number;
}

export interface SolverClientOptions {
  createWorker: () => WorkerLike;
  debounceMs?: number;
  timeoutMs?: number;
  delayMs?: number;
  /** A result already known for a key (the prerendered first view); requesting that key reuses it. */
  initial?: { key: string; result: SolveResult };
}

/**
 * Runs searches off the main thread. Only the latest request can publish:
 * every response carries its request id and snapshot key, and anything older is dropped.
 * A newer request terminates a busy worker so stale work never competes for the CPU.
 */
export function createSolverClient(opts: SolverClientOptions) {
  const debounceMs = opts.debounceMs ?? 120;
  const timeoutMs = opts.timeoutMs ?? 20_000;
  let worker: WorkerLike | null = null;
  let busy = false;
  let seq = 0;
  let currentId = 0;
  let debounce: ReturnType<typeof setTimeout> | null = null;
  let timeout: ReturnType<typeof setTimeout> | null = null;
  let lastDone: Done | null = opts.initial
    ? { status: 'done', key: opts.initial.key, result: opts.initial.result, ms: 0 }
    : null;
  let state: SolverState = lastDone ?? { status: 'idle' };
  let lastKey: string | null = opts.initial?.key ?? null;
  const listeners = new Set<() => void>();

  const set = (s: SolverState) => {
    state = s;
    if (s.status === 'done') lastDone = s;
    for (const l of listeners) l();
  };

  function spawn(): WorkerLike {
    const w = opts.createWorker();
    w.onmessage = (e) => {
      const msg = e.data;
      if (msg.id !== currentId) return; // stale: a newer request exists
      busy = false;
      if (timeout) clearTimeout(timeout);
      if (msg.ok) set({ status: 'done', key: msg.key, result: msg.result, ms: msg.ms });
      else set({ status: 'error', key: msg.key, message: msg.error });
    };
    w.onerror = (e) => {
      busy = false;
      if (timeout) clearTimeout(timeout);
      e.preventDefault?.();
      worker?.terminate();
      worker = null;
      if (lastKey) set({ status: 'error', key: lastKey, message: 'The search stopped unexpectedly.' });
    };
    return w;
  }

  function run(key: string, request: SolveRequest) {
    if (busy && worker) {
      worker.terminate();
      worker = null;
    }
    worker ??= spawn();
    const id = ++seq;
    currentId = id;
    busy = true;
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => {
      if (currentId !== id) return;
      worker?.terminate();
      worker = null;
      busy = false;
      set({ status: 'error', key, message: 'The search took too long.' });
    }, timeoutMs);
    worker.postMessage({ id, key, request, delayMs: opts.delayMs });
  }

  return {
    getState: () => state,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    /** Schedules a search for `key`. Repeating the current key is a no-op unless `force`. */
    request(key: string | null, request: SolveRequest | null, force = false) {
      // Re-requesting the current key must not cancel the search already scheduled for it.
      if (key && request && !force && key === lastKey && state.status !== 'error') return;
      if (debounce) clearTimeout(debounce);
      if (!key || !request) {
        lastKey = null;
        currentId = ++seq; // invalidate anything in flight
        set({ status: 'idle' });
        return;
      }
      lastKey = key;
      const previous = lastDone;
      set({ status: 'pending', key, previous });
      debounce = setTimeout(() => run(key, request), debounceMs);
    },
    cancel() {
      if (debounce) clearTimeout(debounce);
      currentId = ++seq;
      worker?.terminate();
      worker = null;
      busy = false;
      lastKey = null;
      set({ status: 'idle' });
    },
    dispose() {
      if (debounce) clearTimeout(debounce);
      if (timeout) clearTimeout(timeout);
      worker?.terminate();
      worker = null;
    },
  };
}

export type SolverClient = ReturnType<typeof createSolverClient>;
