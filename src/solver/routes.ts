import type { Recipe } from '../domain/recipe';

/** A forward-validated plan. Shared by the worker and the UI without pulling in the search code. */
export interface Route {
  recipe: Recipe;
  /** Guaranteed degree (low bound). */
  degree: number;
  degreeHigh: number;
  cashHi: number;
  cashLo: number;
  /** Tower placements (required T5s, extra T5s, sacrifices). */
  newTowers: number;
  clicks: number;
  extraPops: number;
  totems: number;
  slider: number;
  key: string;
}


export const easyOrder = (x: Route, y: Route) =>
  x.newTowers - y.newTowers ||
  x.extraPops - y.extraPops ||
  x.totems - y.totems ||
  x.clicks - y.clicks ||
  x.cashHi - y.cashHi ||
  x.key.localeCompare(y.key);

export const cheapestOrder = (x: Route, y: Route) =>
  x.cashHi - y.cashHi ||
  x.newTowers - y.newTowers ||
  x.extraPops - y.extraPops ||
  x.totems - y.totems ||
  x.clicks - y.clicks ||
  x.key.localeCompare(y.key);

