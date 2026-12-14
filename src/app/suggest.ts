import type { PriceRow } from '../solver/search';
import type { Route } from '../solver/routes';

export interface Suggestion {
  kind: 'first' | 'middle' | 'cash-max';
  degree: number;
  /** Fewest new towers at this degree. */
  easy: Route;
  /** Least cash at this degree (may equal `easy`). */
  cheapest: Route;
}

/**
 * Up to three starting points computed from the cost-by-degree rows, with nothing assumed about
 * the player's cash: the cheapest Paragon, the highest degree that cash alone can reach (no extra
 * pops), and the reachable degree whose cost sits closest to the middle of the two.
 */
export function suggestions(rows: readonly PriceRow[]): Suggestion[] {
  const reachable = rows.filter(
    (r): r is PriceRow & { easy: Route; cheapest: Route } => r.easy !== null && r.cheapest !== null,
  );
  if (!reachable.length) return [];
  const make = (kind: Suggestion['kind'], r: (typeof reachable)[number]): Suggestion => ({
    kind,
    degree: r.degree,
    easy: r.easy,
    cheapest: r.cheapest,
  });
  const first = reachable[0]!;
  const last = reachable[reachable.length - 1]!;
  if (last === first) return [make('first', first)];
  const out = [make('first', first)];
  const inner = reachable.slice(1, -1);
  if (inner.length) {
    const mid = (first.cheapest.cashHi + last.cheapest.cashHi) / 2;
    const middle = inner.reduce((a, b) =>
      Math.abs(b.cheapest.cashHi - mid) < Math.abs(a.cheapest.cashHi - mid) ? b : a,
    );
    out.push(make('middle', middle));
  }
  out.push(make('cash-max', last));
  return out;
}
