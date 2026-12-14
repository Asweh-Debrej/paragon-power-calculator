# Architecture

A static, local-first single-page app. No backend, accounts or telemetry; nothing leaves the browser.

## Layers

| Layer  | Folder       | Owns                                                                   | May import           |
| ------ | ------------ | ---------------------------------------------------------------------- | -------------------- |
| Data   | `src/data`   | Versioned rule profile, zod validation, fail-closed loading            | nothing              |
| Domain | `src/domain` | Legal paths, prices, setup accounting, power and degree, recipe replay | data                 |
| Solver | `src/solver` | Route search (runs in a Web Worker)                                    | domain, data         |
| App    | `src/app`    | Workspace schema, commands, undo, persistence, solver orchestration    | domain, solver types |
| UI     | `src/ui`     | React components, drafts, layout                                       | everything above     |

Pricing, power and legality exist only in `src/domain`. The solver re-derives nothing: every route it returns is replayed through `checkPlan` (`src/domain/recipe.ts`), and any mismatch is dropped and counted (`rejected`, asserted zero in tests).

## Unverified mechanics as ranges

`evaluate(input, LOW | HIGH)` in `src/domain/power.ts`:

- **low**: floors each power category, excludes cash paid for extra T5s, uses the lower Easy price.
- **high**: floors the exact sum once, includes extra-T5 cash, uses the higher Easy price.

When the two degrees differ, the UI shows a range and names the factor responsible. Recommendations must reach their target under **low**, so they hold whichever way the game behaves. All arithmetic is integer-exact: the cash term is compared against its cap before multiplying, so it never exceeds 2^53. The high mode uses BigInt.

## Solver

For one Paragon, everything except sacrifice cash is a small discrete choice: how to cover each missing T5 (buy one, or upgrade a tower you own), how many extra T5s, how many totems, and whether to use allowed extra pops. These are enumerated. Sacrifice cash is handled exactly:

1. **Reachable-sum DP** (`src/solver/dp.ts`) over total sacrifice cash, in units of the gcd of all prices (normally $5). New towers are unbounded items. Each tower you already own is a 0/1 layer: upgrade it to one target or leave it. For every reachable sum, the DP keeps the fewest placements, then the fewest upgrade clicks.
2. For each sum, the cheapest legal slider (and allowed extra pops) that reaches the target is computed exactly, then rounded up to the slider step.
3. Routes form a Pareto frontier over cash, new towers, extra pops and totems. **Easy** picks the fewest towers, then pops, totems, clicks and cash. **Cheapest** picks the least cash.
4. Sums beyond "slider-free point + one item" are skipped. Dropping an item from such a composition would still reach the target, cost less, and need no more towers.

Exactness is checked against a brute-force oracle (`tests/solver/oracle.ts`) that uses only domain functions. On Easy the DP keeps one composition per cash sum, so with interval prices it reports `best-found`. It also reports `best-found` if a memory guard trims the existing-tower layers. Only a `complete` search may report a target as unreachable.

## State and persistence

- The `Workspace` (`src/app/schema.ts`) holds inputs only: game context (shared budget, totems, co-op) and per-Paragon setup and plan. Derived numbers are never stored.
- Every change is a `Command` (`src/app/commands.ts`), reduced purely. The store (`src/app/store.ts`) keeps 100 undo steps and merges rapid edits of one field into one step.
- Saving (`src/app/persistence.ts`) is debounced. Loading validates with zod and runs explicit migrations. On any failure it keeps the original under a backup key and starts fresh. Data from a newer schema is never overwritten.

## Stale-result protection

`src/app/solverClient.ts` keys every request by the full normalized snapshot plus the profile id. A newer request terminates a busy worker. Responses for an older id are ignored. The UI treats a result as current only when its key equals the current key; otherwise it is shown dimmed as "Updating" and Apply is disabled. Any invalid draft clears the result rather than leaving an old one visible.

## Recipe previews (v1.1)

A proposed recipe can be edited before it is recorded. Edits live in component state (`RouteView`), as a stack of recipes for undo; the workspace never sees them.

1. `editRecipe` (`src/app/draft.ts`) applies one edit: a count, a sacrifice path, or dropping a line. `lineLimits` says what each line allows (required T5s are fixed, owned-tower upgrades are capped by the towers owned, totems by stock). Identical purchases merge. The result has no slider.
2. `compensateSlider` (`src/domain/recipe.ts`) finds the smallest slider, in slider steps and at most the slider maximum, that keeps the target degree under the low model. Degree never falls as the slider grows, so it is a binary search, and every probe is a full `checkPlan` replay. With a budget the slider never exceeds the cash left after the rest of the recipe. When the target is out of reach it uses the smallest slider giving the best possible degree and reports the cash or power still missing.
3. Any `checkPlan` problem (over budget, target missed, limit broken, banned tier) is shown in place and blocks "I placed these". Recording goes through the existing `applyRoute` command, so it is one undo step.

`checkPlan` also rejects buying a banned tier, matching the solver's own rule; the solver passes its bans in, and its rejected count stays zero in tests. Compensation takes 1.4 ms (median) on a 10-line Ace recipe, so it runs on the main thread.

## Themes (v1.1)

Tokens for both themes are in `src/styles/tokens.css`. `src/app/theme.ts` resolves the choice (system, light or dark), persists it under its own key and applies `data-theme` on `<html>`. The inline script in `index.html` does the same before the first paint, so there is no flash and the workspace is never touched.

## Deviations from the handoff

See `README.md`.
