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

## Balanced route (v1.2)

`balancedRoute` in `src/solver/search.ts` derives Balanced from Cheapest instead of searching again. A tower that replaces slider cash saves about 1/21 of what it replaces whatever its price, so with one path the priciest allowed paths come within the last tower's rounding of Cheapest's saving, with the fewest towers. It keeps Cheapest's upgrades, T5s, totems and pops, puts every new sacrifice on one of the three priciest allowed paths, and walks the count downhill on cash. The slider is recomputed by `compensateSlider`, so every candidate is replayed through `checkPlan` under the low model, the limits and the budget. Rerunning the exact search restricted to each path would repeat the owned-tower DP per path, which is the slow part. `tests/solver/balanced.test.ts` checks one sacrifice path, the degree, the budget, and a cost between Cheapest and Cheapest plus one tower.

## Recipe previews (v1.1)

A proposed recipe can be edited before it is recorded. Edits live in component state (`RouteView`), as a stack of recipes for undo; the workspace never sees them.

1. `editRecipe` (`src/app/draft.ts`) applies one edit: a count, a sacrifice path, or dropping a line. `lineLimits` says what each line allows (required T5s are fixed, owned-tower upgrades are capped by the towers owned, totems by stock). Identical purchases merge. The result has no slider.
2. `compensateSlider` (`src/domain/recipe.ts`) finds the smallest slider, in slider steps and at most the slider maximum, that keeps the target degree under the low model. Degree never falls as the slider grows, so it is a binary search, and every probe is a full `checkPlan` replay. With a budget the slider never exceeds the cash left after the rest of the recipe. When the target is out of reach it uses the smallest slider giving the best possible degree and reports the cash or power still missing.
3. Any `checkPlan` problem (over budget, target missed, limit broken, banned tier) is shown in place and blocks "I placed these". Recording goes through the existing `applyRoute` command, so it is one undo step.

`checkPlan` also rejects buying a banned tier, matching the solver's own rule; the solver passes its bans in, and its rejected count stays zero in tests. Compensation takes 1.4 ms (median) on a 10-line Ace recipe, so it runs on the main thread.

## Themes (v1.1)

Tokens for both themes are in `src/styles/tokens.css`. `src/app/theme.ts` resolves the choice (system, light or dark), persists it under its own key and applies `data-theme` on `<html>`. The inline script in `index.html` does the same before the first paint, so there is no flash and the workspace is never touched.

## Visual system (v1.2)

Surface treatment says what an element does, before its label is read:

- **Raised, for actions.** Buttons (`Btn`) and the empty-list add button: a face over a base of the same material one step darker (`--secondary-base`, `--action-base`, `--danger-base`), 3 to 4px. The base is the face's own lower shadow, so on press the face moves down and the base collapses with it: the lower edge disappears and nothing shows above the face. The base is never an accent colour.
- **Inset, for entry.** Number fields, the difficulty select and list steppers share `--well`, lit from above in both themes: shade along the top, a lighter lower lip. The 3:1 boundary (`--field-edge`) is the top edge in light and the lower lip in dark, wherever its value is physically right. A dark lower edge is never used on an input, since that is how a button draws its base. Checkboxes and segment tracks are recessed too.
- **Seated, for selections and items.** T5 tiles, bought tiers, the chosen route, selected segments, suggestion cards and the Paragon picker: a 2px base (`--tile-base`) at most, so they never read as primary actions. Not chosen is flat or recessed. State is a small cue: a check badge, full-colour art against greyscale, the seat itself.
- **Grounded, for content.** Panels, the headline, callouts and lists: a tone and a hairline (`--surface-edge`), never a drop shadow. Lists of content (towers, recipe, routes, tables) are one surface with `--divider` lines between rows, not a card per row.
- **Floating.** Popovers, the toast and the mobile bar are the only layers with a shadow (`--shadow-pop`).

Status colour follows the same restraint. Body text stays in the main ink and the icon and tint carry the severity: a note (`--info`) is information, caution (`--warning`) asks for a decision, error blocks something. A missing prerequisite is neutral, not a warning. Font weights come from four tokens (`--weight-body` to `--weight-strong`).

Nothing glows: no halos or sunbursts behind portraits, no radial glows, no soft-edged shimmer (the busy sweep is a solid segment), no blurred coloured shadows.

There is no drawn logo or illustration. The app's identity is the wordmark and the genuine game artwork; anything pictorial comes from the vendored icons in `src/assets/icons`, and is never drawn by hand.

## Defaults

A Paragon nobody has touched starts with its three T5s built (`defaultSetup` in `src/app/schema.ts`, the cheapest T5 on each path), because every player who plans a Paragon already knows it needs them. Marking one as not built is the exception, for planning before the T5s exist: the plan then buys it. Saved families keep whatever they had. T5 tiers are not offered as bans, since a banned T5 only means there is no Paragon; a T5 ban in older saved data still gets the "lift those bans" recovery.

## Deviations from the handoff

See `README.md`.
