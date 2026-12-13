import { describe, expect, it, vi } from 'vitest';
import { createSolverClient, type WorkerLike } from '../../src/app/solverClient';
import type { WorkerRequest, WorkerResponse } from '../../src/solver/worker';
import type { SolveRequest, SolveResult } from '../../src/solver/search';

class FakeWorker implements WorkerLike {
  static all: FakeWorker[] = [];
  onmessage: ((e: MessageEvent<WorkerResponse>) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  sent: WorkerRequest[] = [];
  terminated = false;
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(m: WorkerRequest) {
    this.sent.push(m);
  }
  terminate() {
    this.terminated = true;
  }
  reply(m: WorkerRequest, ok = true) {
    const data: WorkerResponse = ok
      ? {
          id: m.id,
          key: m.key,
          ok: true,
          result: {
            outcome: { kind: 'explore', rows: [] },
            status: 'complete',
            notes: [],
            rejected: 0,
          } as SolveResult,
          ms: 1,
        }
      : { id: m.id, key: m.key, ok: false, error: 'boom' };
    this.onmessage?.({ data } as MessageEvent<WorkerResponse>);
  }
}

const req = {} as SolveRequest;

describe('solver client (A09)', () => {
  it('drops a slow older result that arrives after a newer one', () => {
    vi.useFakeTimers();
    FakeWorker.all = [];
    const c = createSolverClient({ createWorker: () => new FakeWorker(), debounceMs: 10 });
    c.request('A', req);
    vi.advanceTimersByTime(15);
    const wa = FakeWorker.all[0]!;
    const msgA = wa.sent[0]!;
    c.request('B', req);
    vi.advanceTimersByTime(15);
    expect(wa.terminated).toBe(true); // busy worker is replaced
    const wb = FakeWorker.all[1]!;
    wb.reply(wb.sent[0]!);
    expect(c.getState()).toMatchObject({ status: 'done', key: 'B' });
    wa.reply(msgA); // late success for A
    wa.reply(msgA, false); // late error for A
    expect(c.getState()).toMatchObject({ status: 'done', key: 'B' });
    vi.useRealTimers();
  });

  it('coalesces rapid edits into one search', () => {
    vi.useFakeTimers();
    FakeWorker.all = [];
    const c = createSolverClient({ createWorker: () => new FakeWorker(), debounceMs: 50 });
    for (const k of ['1', '12', '123']) {
      c.request(k, req);
      vi.advanceTimersByTime(20);
    }
    vi.advanceTimersByTime(60);
    expect(FakeWorker.all).toHaveLength(1);
    expect(FakeWorker.all[0]!.sent.map((m) => m.key)).toEqual(['123']);
    vi.useRealTimers();
  });

  it('an invalid input clears results immediately and invalidates in-flight work', () => {
    vi.useFakeTimers();
    FakeWorker.all = [];
    const c = createSolverClient({ createWorker: () => new FakeWorker(), debounceMs: 5 });
    c.request('A', req);
    vi.advanceTimersByTime(10);
    const w = FakeWorker.all[0]!;
    c.request(null, null);
    w.reply(w.sent[0]!);
    expect(c.getState()).toEqual({ status: 'idle' });
    vi.useRealTimers();
  });

  it('times out and allows retry', () => {
    vi.useFakeTimers();
    FakeWorker.all = [];
    const c = createSolverClient({ createWorker: () => new FakeWorker(), debounceMs: 5, timeoutMs: 100 });
    c.request('A', req);
    vi.advanceTimersByTime(200);
    expect(c.getState()).toMatchObject({ status: 'error', key: 'A' });
    c.request('A', req, true);
    vi.advanceTimersByTime(10);
    const w = FakeWorker.all.at(-1)!;
    w.reply(w.sent.at(-1)!);
    expect(c.getState()).toMatchObject({ status: 'done', key: 'A' });
    vi.useRealTimers();
  });
});

describe('solver client regressions', () => {
  it('re-requesting the same key during the debounce does not cancel the search', () => {
    vi.useFakeTimers();
    FakeWorker.all = [];
    const c = createSolverClient({ createWorker: () => new FakeWorker(), debounceMs: 50 });
    c.request('A', req);
    vi.advanceTimersByTime(10);
    c.request('A', req); // e.g. a React StrictMode effect re-run
    vi.advanceTimersByTime(60);
    expect(FakeWorker.all[0]?.sent.map((m) => m.key)).toEqual(['A']);
    vi.useRealTimers();
  });
});
