/**
 * Exact reachable-sum DP for sacrifice cash.
 *
 * Index: total extra sacrifice cash in units of the gcd of all item prices.
 * Value: the lowest effort weight (placements first, then upgrade clicks) that reaches that exact sum,
 * plus the Easy price uncertainty (hi - lo) of that composition.
 *
 * New towers are unbounded items. Each existing tower is a 0/1 multiple-choice layer
 * (upgrade it to one of its targets, or leave it). Layers keep a choice per sum for reconstruction.
 */

export interface DpItem {
  /** Price in units (hi bound / unit). */
  units: number;
  /** placements * PLACEMENT_WEIGHT + clicks */
  weight: number;
  /** hi - lo price, in dollars. */
  delta: number;
}

export const PLACEMENT_WEIGHT = 1 << 13;
export const INF = 0x3fffffff;
const NONE = 255;

export interface CashDp {
  size: number;
  weight: Int32Array;
  delta: Int32Array;
  /** Unbounded stage: index of the last new-tower item, -1 at the origin. */
  back: Int16Array;
  /** One array per existing tower layer: option index chosen at each sum, 255 = untouched. */
  choices: Uint8Array[];
}

export function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

export function buildBase(size: number, newItems: DpItem[]): CashDp {
  const weight = new Int32Array(size + 1).fill(INF);
  const delta = new Int32Array(size + 1);
  const back = new Int16Array(size + 1).fill(-1);
  weight[0] = 0;
  for (let s = 1; s <= size; s++) {
    let bw = INF;
    let bd = 0;
    let bi = -1;
    for (let i = 0; i < newItems.length; i++) {
      const it = newItems[i]!;
      if (it.units > s) continue;
      const pw = weight[s - it.units]!;
      if (pw === INF) continue;
      const w = pw + it.weight;
      const d = delta[s - it.units]! + it.delta;
      if (w < bw || (w === bw && d < bd)) {
        bw = w;
        bd = d;
        bi = i;
      }
    }
    weight[s] = bw;
    delta[s] = bd;
    back[s] = bi;
  }
  return { size, weight, delta, back, choices: [] };
}

/** Applies existing-tower layers to a copy of the base. The base is not modified. */
export function withLayers(base: CashDp, layers: DpItem[][]): CashDp {
  if (!layers.length) return base;
  const size = base.size;
  const weight = base.weight.slice();
  const delta = base.delta.slice();
  const choices: Uint8Array[] = [];
  for (const options of layers) {
    const choice = new Uint8Array(size + 1).fill(NONE);
    for (let s = size; s >= 1; s--) {
      let bw = weight[s]!;
      let bd = delta[s]!;
      let bc = NONE;
      for (let o = 0; o < options.length; o++) {
        const it = options[o]!;
        if (it.units > s) continue;
        const pw = weight[s - it.units]!;
        if (pw === INF) continue;
        const w = pw + it.weight;
        const d = delta[s - it.units]! + it.delta;
        if (w < bw || (w === bw && d < bd)) {
          bw = w;
          bd = d;
          bc = o;
        }
      }
      if (bc !== NONE) {
        weight[s] = bw;
        delta[s] = bd;
        choice[s] = bc;
      }
    }
    choices.push(choice);
  }
  return { size, weight, delta, back: base.back, choices };
}

export const buildDp = (size: number, newItems: DpItem[], layers: DpItem[][]): CashDp =>
  withLayers(buildBase(size, newItems), layers);

/** Walks back from sum `s`: returns chosen option per layer (or -1) and new-item indices. */
export function reconstruct(
  dp: CashDp,
  s: number,
  newItems: DpItem[],
  layers: DpItem[][],
): { layerChoices: number[]; newPicks: number[] } {
  const layerChoices = new Array<number>(layers.length).fill(-1);
  for (let u = layers.length - 1; u >= 0; u--) {
    const c = dp.choices[u]![s]!;
    if (c !== NONE) {
      layerChoices[u] = c;
      s -= layers[u]![c]!.units;
    }
  }
  const newPicks: number[] = [];
  while (s > 0) {
    const i = dp.back[s]!;
    if (i < 0) throw new Error('DP reconstruction failed');
    newPicks.push(i);
    s -= newItems[i]!.units;
  }
  return { layerChoices, newPicks };
}
