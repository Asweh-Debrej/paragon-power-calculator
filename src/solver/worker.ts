import { requireProfile } from '../data';
import { solve, type SolveRequest } from './search';

export interface WorkerRequest {
  id: number;
  key: string;
  request: SolveRequest;
  /** Development only: artificial delay to exercise slow-search handling. */
  delayMs?: number;
}

export type WorkerResponse =
  | { id: number; key: string; ok: true; result: ReturnType<typeof solve>; ms: number }
  | { id: number; key: string; ok: false; error: string };

interface WorkerScope {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(msg: WorkerResponse): void;
}
const scope = self as unknown as WorkerScope;

scope.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const { id, key, request, delayMs } = e.data;
  try {
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    const t0 = performance.now();
    const result = solve(requireProfile(), request);
    scope.postMessage({ id, key, ok: true, result, ms: performance.now() - t0 } satisfies WorkerResponse);
  } catch (err) {
    scope.postMessage({
      id,
      key,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    } satisfies WorkerResponse);
  }
};
