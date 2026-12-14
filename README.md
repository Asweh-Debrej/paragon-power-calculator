# Paragon Planner

A planning tool for Bloons TD 6 Paragons. Pick a Paragon, then in one workspace:

- **Check a setup**: enter the towers you own and their pops, and read the degree you would get.
- **Plan from a budget**: enter the cash you have, and get the highest affordable degree with a step-by-step recipe.
- **Reach a degree**: enter a target and compare the easiest route (fewest new towers) with the cheapest one.

Every number comes from a pinned game-data export. Mechanics that are not yet verified in game show up as a range, never as a guess.

Application release **v1.1**: a visual and interaction revision of v1 (see below). The rules, data and optimizer are unchanged.

## Quick start

Requires Node 24+ (26 pinned in `.nvmrc`) and pnpm 11. Python 3 is used only for the handoff check.

```bash
pnpm install
pnpm dev            # http://localhost:5173
```

| Command                                                                       | What it does                                                                                                                                                                                     |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`                                                                    | Development server. Add `?scenario=owned` (or `empty`, `partial`, `high-damage`, `d100`, `no-afford`, `banned`, `long-recipe`, `slow-search`, `broken-storage`) to load a dev fixture. Dev only. |
| `pnpm build` / `pnpm preview`                                                 | Production build into `dist/`, then serve it on port 4173                                                                                                                                        |
| `pnpm lint` / `pnpm typecheck`                                                | ESLint (zero warnings) and TypeScript strict                                                                                                                                                     |
| `pnpm test`                                                                   | Vitest: unit, property, solver oracle, integration and data checks                                                                                                                               |
| `pnpm e2e`                                                                    | Playwright on desktop, 200% zoom, phone, 320px and iPhone WebKit (first run: `pnpm exec playwright install chromium webkit`)                                                                     |
| `pnpm check:handoff`                                                          | The original handoff consistency script                                                                                                                                                          |
| `pnpm data:validate`                                                          | Schema and semantic checks of the committed rule profile                                                                                                                                         |
| `pnpm verify`                                                                 | Everything above except E2E, as run in CI                                                                                                                                                        |
| `pnpm data:fetch && pnpm data:build`                                          | Regenerate the profile from the pinned export (see `docs/DATA-UPDATE.md`)                                                                                                                        |
| `pnpm assets:fetch`                                                           | Fetch and vendor icons (see below)                                                                                                                                                               |
| `node scripts/dev/review.mjs <url> <dir> <tag> [light\|dark] [pages\|states]` | Design review captures in both themes at desktop, phone, 320px and 200% zoom, plus open menus, editor, shortfall and error states                                                                |

## What v1.1 changed

Built from the v1.1 handoff (`docs/handoff-v1.1/`), which supersedes the original handoff on visual and interaction matters only.

- **Two themes.** Playful Workshop (light) and Game Companion (dark). The app follows the system setting until you pick one with the moon/sun button; the choice is saved under its own key (`paragon-planner/theme`), separate from your workspace, and applied by a small script in `index.html` before the first paint. "Match system theme" in the menu goes back to following the system.
- **Pressable controls.** Actions are raised faces on a darker base. On press only the face moves, so the hit area and the layout never shift. Inputs are recessed wells, segmented controls seat the selected option, and steppers have tactile minus/plus buttons with direct entry.
- **Start useful.** With no cash and no target, the plan offers three computed starting points (cheapest Paragon, a middle ground, the most cash alone can buy) instead of a cost table; one tap sets the target. The full table is under "All degrees".
- **Trade-offs before choosing.** The Easy and Cheapest cards show each route's new towers and cash, and the saving.
- **Editable recipes.** Change a quantity or a sacrifice path, or drop a line, and the plan previews the result: the slider is recomputed as the smallest legal amount that keeps the degree, within your cash, through the same forward check the optimizer uses. If the degree can no longer be kept, the actual degree and the shortfall are shown and recording is blocked. Nothing touches your towers until "I placed these"; "Undo edit" and "Restore plan" are always there.
- **Quicker setup.** Each required T5 is a one-tap toggle (with undo), a tower can be duplicated into the add form, and Quick total can copy its numbers from the tower list without losing the list.
- **Recovery.** An unreachable target offers "Target Degree N instead", a tower limit offers to raise it, and a banned required T5 offers to lift those bans. None of these change anything until tapped.
- **Type.** Fredoka for display numbers and titles, Figtree (tabular figures) for everything else, both self-hosted.

## Supported rules

- **Game data**: BTD6 v58.1 export ([Btd6ModHelper/btd6-game-data](https://github.com/Btd6ModHelper/btd6-game-data) at `ecbe17b`). It supplies prices, legal crosspaths, Paragon prices, the degree table, power caps and constants, difficulty cost mods, totem price, stock and power. v58.2 has no export yet, and its patch notes could not be retrieved for review, so any v58.2 price changes are unverified.
- **Power**: v57 rules. Pops plus 4x bonus income (cap 125,000). Sacrifice cash plus slider at 1.05x (cap 80,000). Extra T5s 6,000 each (cap 50,000). Totems 2,000 each. Total cap 200,000. Ordinary tiers give no power.
- **Difficulties**: Easy, Medium, Hard, Impoppable (1.20 = Hard + Impoppable mods, additive) and CHIMPS (Hard prices; bonus income ignored).
- **Your inputs**: co-op (pooled budget, labelled as an assumption), extra-T5 allowance (co-op, Master Double Cross, Silas), Geraldo totems placed and buyable, banned upgrades, max new towers, extra pops you will earn first.
- **Not supported**: discounts and Monkey Knowledge price effects (enter the price you actually paid per tower instead), Paragon boosts, modded or custom rules, map placement space, and performance or DPS claims.

### What is estimated

| Open question                                 | How it is handled                                           | How to settle it |
| --------------------------------------------- | ----------------------------------------------------------- | ---------------- |
| Whether cash paid for extra T5s counts        | Degree range; plans assume it does not                      | Probe P3         |
| Whether power is floored per category or once | Degree range; plans assume per category                     | Probe P2         |
| Slider maximum and step                       | Assumes $1 steps; never recommends slider past the cash cap | Probe P4         |
| Easy prices (sources round differently)       | Cash needed uses the higher price, power the lower          | Probe P5         |

The probes are in `docs/GAME-PROBES.md`. Results go into `tests/fixtures/game-observed/`.

## Icons

463 icons are resolved to exact Bloons Wiki files: per Paragon its upgrade icon and its portrait, per tower the base portrait, 15 upgrade icons and 15 tier portraits (the wiki has no crosspath portraits), and the totem. Towers are drawn with the portrait of their main path's tier, because the tower changes look with every upgrade; upgrade choices use the upgrade icons. Anything not vendored falls back to the next icon, then to text.

The wiki's image host serves a Cloudflare challenge to scripts and headless browsers, so the icons come from a browser:

1. Run `pnpm assets:fetch`. For whatever it cannot download it writes `docs/verification/icon-download.html`.
2. Open that page in a browser and use **Save page as, Web page complete** into an empty folder.
3. Run `pnpm assets:fetch --from "<folder>_files"`, with one `--from` per folder saved so far. Then review `docs/verification/asset-contact-sheet.html` once.

Browsers receive WebP copies rather than the original PNGs, so the SHA-1 cannot match. Those files are matched by the CDN file name and the original's pixel size instead, and `src/data/assets.json` records which check each icon passed. Keep the names the browser gives.

## Deviations from the handoff

- **Easy and Cheapest plus a route ladder replace "Balanced".** Each extra top-price sacrifice saves about 5% of its own price compared with the slider, so cash against towers is nearly a straight line with no natural middle point. The ladder shows the exact options in between, and picking one sets "at most N new towers".
- **Ranges instead of a single "Estimate".** Unverified mechanics give a low and a high degree. Plans are guaranteed under the low one.
- **Prices from the game export**, not the community snapshot, which is kept as a cross-check. One difference was found: Ground Zero is $16,000, not $18,000. The export and the wiki's update history agree.
- **Totem power, price and stock are extracted** (`ParagonSacrificeBonusModel.bonus = 2000`, $26,000, stock 1 to 2, +1 per round), not community figures.
- **Extra T5s are only suggested as new purchases**, within the allowance you enter. Upgrading an owned tower can cover a _missing_ required T5.
- **Tower portraits in recipe steps.** The handoff asks for base and upgrade icons for build actions. Steps show the tower's portrait for its tier instead, since that is what players recognise on the map; upgrade choices keep the upgrade icons.
- **No "Balanced" preference in v1.1 either.** The v1.1 design system lists easy/cheapest/balanced; the reason above still holds, so the cards show both routes' numbers and "Compare routes" offers the in-between options.
- **Recipe edits keep the degree with the slider only.** The v1.1 interaction spec asks for compensation "with valid slider contributions"; pops, totems and extra T5s are never added on your behalf.
- **Not implemented** (P1 in the handoff): shareable URLs, saved scenarios, offline reload, per-tower pop counters, per-player co-op cash.

## Layout

```
src/data      rule profile (generated) and validation
src/domain    paths, prices, setup accounting, power, recipes
src/solver    route search (Web Worker)
src/app       workspace schema, commands and undo, persistence, solver client,
              theme preference, recipe drafts, starting-point suggestions
src/ui        React components (Btn is the pressable primitive)
src/styles    tokens.css (both themes) and app.css
scripts       data and icon pipelines, dev review helpers
tests         unit, property, solver oracle, integration, data
e2e           Playwright
docs          architecture, data updates, probes, the original and v1.1 handoffs
```

## Deploying

`pnpm build` writes a self-contained static site to `dist/`, with relative asset paths, so it works from any folder on any static host. There is no server code and no environment configuration.

## Verification

See `VERIFICATION.md` for what passed, what failed, and what is outstanding.
