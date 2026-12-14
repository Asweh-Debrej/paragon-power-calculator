# Verification report

Date: 2026-12-14. Machine: Windows 11, Node 26.12.1, pnpm 11.28.10, Python 3.14, Playwright 1.66 (Chromium 160, WebKit 27.2). Rule profile `btd6-58.1` (export commit `ecbe17b`).

Model fixtures check the arithmetic of the candidate rules. They are **not** game observations. No in-game test has been run yet.

## v1.2 refinement review

v1.2 refines the v1.1 interface from a review of the rendered app in both themes, at 1366, 1440, 390, 375 and 320px and at 200% zoom, across the first-use, populated, recipe, preview, shortfall, unreachable, invalid-input, editor, storage-notice and ladder states. Rules, data and the optimizer are unchanged. Captures are in `docs/verification/v1.2/`.

| Area              | Result                                                                                                                                                                                                                                                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Depth             | Surface says what an element does: raised for actions, inset for entry (fields, the difficulty select, list steppers), seated (2px) for selections and items, grounded for content, shadows only on floating layers. Panel shadows, the plan accent strip and the dotted canvas are gone; lists are one surface with dividers.      |
| Colour            | Every base is its face's material one step darker; no component sits on an accent strip. Information, caution and error each have one treatment with body text in the main ink. The dark warning no longer equals the dark action colour. 86 contrast checks (43 pairs per theme), including the new inset and hero surfaces.       |
| Copy              | Removed: field hints that restated labels, "Same route as Easy" (the choice now disappears), the recipe tip, the assumption chips, the cost split, the always-on "Includes the missing T5s". Kept: limitations (map space, unverified slider maximum, Easy rounding, co-op transfers) and anything that prevents a mistake.         |
| Defaults          | A new Paragon starts with its three T5s built; T5 tiers are no longer offered as bans. Saved families are untouched (no schema change). Unit test: a new Paragon has all three, one can be marked not built and is then bought by the plan. E2E A01: Degree 1 is $150,000 with T5s built, $245,415 with all three marked not built. |
| Accessibility     | axe WCAG 2.2 AA clean in both themes on desktop, 200% zoom, phone, 320px and iPhone WebKit.                                                                                                                                                                                                                                         |
| Engineering gates | `pnpm verify` passes (handoff check, data validation, format, lint, typecheck, 427 unit and integration tests, build). E2E 42/42.                                                                                                                                                                                                   |
| Bundle            | Main-thread JS 444.4 kB (133.6 kB gzip), v1.1 446.0 kB (134.1 kB gzip). CSS 44.6 kB (9.3 kB gzip), v1.1 44.4 kB (9.6 kB gzip).                                                                                                                                                                                                      |

### Deployment (Cloudflare)

- `pnpm build:cloudflare` (the Git build command) passes locally: 431 tests, typecheck, build, and `dist/_headers` with the inline-script hash taken from the built `index.html`.
- `wrangler deploy --dry-run` (Wrangler 4.173) accepts `wrangler.jsonc`: 251 files from `dist/`, assets only, no bindings.
- `e2e/deploy.spec.ts` replays the generated headers on every response, including the worker script, in Chromium and iPhone WebKit: the pre-paint theme script, the solver worker, game art, fonts and storage all work with no policy violation. It caught Zod's `eval` probe, now disabled with `jitless`.
- No runtime request leaves the origin: the only external URLs in the bundle are text (attributions, schema ids, React error links) and the footer link.
- Not verified from here: the first build on Cloudflare itself, including the Node 26 install from `.nvmrc` (the image preinstalls 22 and 24). `docs/DEPLOY.md` gives the fallback.

### Search and discoverability

- Live audit before the change (2026-12-14): the page served an empty `#root` to anything that does not run JavaScript, the title was only "Paragon Planner", there was no canonical URL, social metadata, favicon or sitemap, and `robots.txt` was only Cloudflare's managed preamble with no rules.
- Now: descriptive title, one description, canonical URL, Open Graph and Twitter tags, `WebSite` and `WebApplication` JSON-LD, favicons from the game's Paragon icon, a real-app social image, `robots.txt` with the sitemap, and `sitemap.xml`. `workers.dev` is turned off and any `*.workers.dev` host is `noindex`.
- The first view is prerendered (24 KiB markup and a 5 KiB plan; 7 KiB gzipped page in total) and hydrated. `e2e/prerender.spec.ts`: the content is present with JavaScript off; a new visitor hydrates with no console error in light and dark, on Chromium and iPhone WebKit; a returning visitor's saved setup appears without the default ever showing.

### Effort, v1.1 and v1.2

| Task                                 | v1.1                                     | v1.2                                          |
| ------------------------------------ | ---------------------------------------- | --------------------------------------------- |
| Plan with the T5s already built      | Tap "I own all 3" first                  | Nothing to tap                                |
| Plan before the T5s are built        | Nothing to tap                           | One tap per T5 not built, with undo           |
| Leave a route picked from the ladder | Find "Back to Cheapest" under the ladder | The × on the chosen card                      |
| Add the first sacrifice towers       | "Add towers" in the section header       | Same, plus the whole empty list is the button |

### Defects found and fixed during the v1.2 review

- Dark theme: `--surface-tint` was almost identical to `--surface-raised`, so quiet buttons (row tools, list steppers) had no visible hover inside lists. The tint is lighter and editors sit on their own inset tone.
- Dark theme: `--warning` equalled `--action` (#f4c478), so cautions looked like buttons. Caution is now orange on a warm grey.
- The invalid-input chip read "Fix Your cash to see a plan"; it is now "Your cash needs fixing".
- UI copy mixed straight and typographic apostrophes; all UI strings use the typographic one.
- With some T5s built and some not, the tiles had different heights and their path links did not line up.

## v1.1 release review

v1.1 is a visual and interaction revision (`docs/handoff-v1.1/`). It does not change the rule profile, prices, power rules or the optimizer, and it does not revalidate BTD6 behaviour. Every engineering gate below was rerun on the v1.1 code.

| Review (V1.1-ACCEPTANCE) | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Light and dark           | Both approved palettes as tokens (`src/styles/tokens.css`), 78 text and component contrast pairs checked per theme. Follows the system, explicit override, persisted apart from the workspace. E2E: the choice survives reload with the workspace intact, and with the app bundle blocked the pre-paint script alone sets the theme (no flash).                                                                                                                                                                             |
| Perceived usability      | Raised faces on a visible base for actions, recessed wells with a 3:1 bottom edge for inputs, seated segmented selections, tactile steppers. Read-only facts (headline, chips, assumptions) are flat.                                                                                                                                                                                                                                                                                                                       |
| Interaction feedback     | Focus-visible, selected, disabled, error and busy states were captured and reviewed in both themes. Hover and pressed are CSS only: E2E measures the button box during a press (it does not move; only the face does), and Enter gets the same press cue as Space. Reduced motion turns every animation off.                                                                                                                                                                                                                |
| Visual craftsmanship     | No dashed placeholders. Working text 16px, labels 13 to 14px; the only smaller text is the tier number on upgrade tiles and the lane labels on phones (11px, both also in the accessible name). Display type for degrees and titles, sunburst portraits, a progress meter, a plan-panel accent. Before and after captures in `docs/verification/v1.1/`.                                                                                                                                                                     |
| Assets                   | 237 of the 239 icons the v1 pipeline resolves are vendored (all 14 Paragons, 14 base towers, the totem, 208 of 210 upgrades). Missing: the Monkey Buccaneer's Faster Shooting and Double Shot, whose own files were not in the saved browser folder; the wiki CDN returns 403 to scripts. They fall back to text. A16 passes with every image blocked.                                                                                                                                                                      |
| First use                | No cash and no target: three computed starting points (no invented resources) and the full table on demand. One tap sets the target (E2E). With a budget: a recipe immediately. With a target: the target is kept through every preference change (E2E).                                                                                                                                                                                                                                                                    |
| Recipe edit              | Count, path and drop edits; slider compensation is the minimum that keeps the degree, within the budget, replayed through `checkPlan`. Unit tests: unchanged solver routes keep their slider exactly (40 random families and targets), dropping a line raises the slider by the least amount (one step less misses), the budget is never exceeded and the shortfall is exact, unreachable targets report power short. E2E: nothing is recorded until confirmed, restore and undo work, an infeasible edit blocks recording. |
| Compare                  | Easy and Cheapest cards show both routes' towers, cash and saving at the same target; the route ladder stays on demand.                                                                                                                                                                                                                                                                                                                                                                                                     |
| Hardening                | Keyboard-only, 320/375/390px, 1366/1440px, 683px (200% zoom), WebKit, touch, rapid edits, reload and storage recovery: 42/42 E2E with no overflow and axe WCAG 2.2 AA clean in both themes.                                                                                                                                                                                                                                                                                                                                 |
| Performance              | Below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

### Effort, before and after

Counted from scripted walkthroughs of the same tasks on v1 and v1.1, not from observing players.

| Task                                             | v1                                                                 | v1.1                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------ | --------------------------------------------------------- |
| First useful plan with nothing entered           | Scan an 11-row table, press "Target"                               | Pick one of three cards: 1 tap                            |
| Reach a degree and see the cash/towers trade-off | Type the target, press Cheapest to see its numbers: 1 field, 1 tap | 1 field (or the stepper); both routes shown without a tap |
| Mark one required T5 as not owned (tower list)   | Tap the tile, then Remove in the editor: 2 taps                    | 1 tap, with undo                                          |
| Plan without one batch of sacrifices             | Not possible directly (only "Max new towers" under Limits)         | Drop the line: 1 tap, slider recomputed                   |
| Add a second group like an existing tower        | Add towers, re-enter the path: 3+ taps                             | Duplicate, then adjust: 2 taps                            |
| Check a setup, plan from a budget                | Unchanged; already minimal                                         | Unchanged                                                 |

### Measured (v1.1)

| Measure                                                               | v1                       | v1.1                                                           |
| --------------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------- |
| Input to updated degree (desktop Chromium, 10 samples, isolated runs) | 2.9 to 8.1 ms            | 2.4 to 9.9 ms                                                  |
| Input to settled plan, including the 120 ms debounce                  | 250 to 405 ms            | 175 to 322 ms                                                  |
| Recipe edit recompute (Ace, Impoppable, 10-line recipe, Degree 79)    | n/a                      | 1.4 ms median, 4.7 ms max (main thread)                        |
| Main-thread JS                                                        | 402.7 kB (122.4 kB gzip) | 446.0 kB (134.1 kB gzip)                                       |
| CSS                                                                   | 17.8 kB (4.1 kB gzip)    | 44.1 kB (9.5 kB gzip)                                          |
| Fonts                                                                 | none                     | about 50 kB in practice (Latin subsets of Fredoka and Figtree) |
| Icons                                                                 | none                     | 237 WebP files, loaded lazily per screen                       |

Under full parallel E2E load the degree update measured up to 64 ms once; the isolated runs above are the representative figures.

### Defects found and fixed during the v1.1 review

- Crosspaths broke across lines at their hyphens on phones ("0-0-" / "2"); paths now never wrap.
- Recipe steppers did not line up between rows on desktop.
- On a 375px phone the header took three rows because a native select sizes to its longest option ("Impoppable"); at 320px "Medium" was cut to "Med..". The select now shrinks and the theme toggle moves into the menu below 400px.
- The floating mobile result bar covered open menus and the Paragon picker (stacking context). Raised the top bar and hid the bar while a popover is open.
- A banned required T5 left no way forward; the shortfall now offers to lift bans on the missing T5 paths.
- Entrance animations faded opacity, so a contrast scan taken mid-animation failed; animations are now transform-only.
- While a plan recomputed, the previous result and the Easy/Cheapest details faded to 50 to 60% opacity, dropping text to 2.4:1. Accessibility scans failed only when they landed in that window (3 of 12 repeats at 320px). Stale results now stay at full contrast; they are desaturated, a sweep runs along the result edge, actions stay disabled and the "Updating" chip shows. 40 of 40 repeats then passed. The fade came from v1; its scans always waited for a settled result, so they never saw it. Axe failures now name the offending elements.
- `checkPlan` did not check banned tiers. It now does; the solver passes its bans in and its rejected count stays zero.

## Passed

| Check                               | Command                                            | Result                                                                     |
| ----------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------- |
| Handoff consistency script          | `pnpm check:handoff`                               | PASS: 200 boundaries, 18 arithmetic cases, 64 legal paths, 8 solver cases  |
| Profile schema and semantics        | `pnpm data:validate`                               | 4/4. Corrupt, negative and truncated profiles are rejected (fail closed)   |
| Format, lint, typecheck             | `pnpm format:check && pnpm lint && pnpm typecheck` | Clean, zero warnings                                                       |
| Unit, property, solver, integration | `pnpm test`                                        | **422 / 422** in 17 files, 0 skipped                                       |
| Production build                    | `pnpm build`                                       | OK                                                                         |
| Browser tests                       | `pnpm e2e`                                         | **42 / 42** across 5 projects, two consecutive full runs on the final code |

What the 422 Vitest tests cover (v1.1 added compensation, draft, suggestion, theme and two-theme contrast tests):

- **Thresholds and model**: all 200 handoff degree boundaries and all 18 model cases (low mode). The profile's threshold table is identical to the handoff's.
- **Legality**: the rule enumeration (64 = 49 + 15) equals the config list in the game export for **all 14 families**. Illegal paths (3-3-0, 2-2-2, 5-5-5 and others) are rejected. The crosspath editor's tap rule always yields a legal path (2,000 seeded runs).
- **Prices**: Medium prices equal the handoff snapshot except one reviewed difference: Ground Zero is $16,000 in the export and $18,000 in the snapshot, and the wiki's update history confirms $16,000. All v58.0 price changes are present. The Paragon price on each difficulty matches published values, including Impoppable $180,000 = 1.20 x price. Hard rounding agrees with two community sources. Easy is an explicit interval.
- **Arithmetic**: integer-exact power with category caps. Raw input is kept and waste is reported. Unsafe magnitudes are rejected rather than losing precision. The range factor that splits a degree is attributed correctly.
- **Accounting**: handoff scenarios A01 to A07. Quick total and itemized are never summed. Actual paid prices survive a difficulty change. The planned slider is never added to a plan's slider (a bug found and fixed during this work). Income is ignored in CHIMPS with a visible note.
- **Solver**:
  - all 8 `solver-small.json` fixtures, plus the OPTIMIZER.md example: D20 for $236,877 by slider vs $232,740 with 10 towers, exactly the $82,740 floor;
  - a **brute-force oracle** built only from domain functions agrees on **150 random target problems** (cheapest cash, and the easiest route's towers, pops and totems) and **100 random budget problems** (highest degree). It is exact on Medium, Hard, Impoppable and CHIMPS; Easy is checked within its documented bounds;
  - properties: more budget never lowers the best degree; more towers or pops never raise the cheapest cash; Cheapest costs no more than Easy; Easy places no more towers than Cheapest; every route reaches its target. Every returned route is replayed through the forward calculator, with **0 rejected** in every test;
  - shortfall outcomes: cash, pops, banned T5 and nothing affordable. A target already met costs only the Paragon.
- **Integration**: coalesced undo; atomic apply and undo of a route plus the budget (A08); no double spending after recording towers; family isolation (A12); A06; grouping of identical towers.
- **Persistence (A10, A13)**: round trip; blank stays distinct from 0; invalid JSON and schema-invalid data are backed up; newer-schema data is never overwritten; migration runs and keeps a backup; a missing migration is recoverable; storage unavailable; a failed write is reported once.
- **Solver client (A09)**: a late success or error from an older request is ignored; rapid edits coalesce; an invalid input clears results and invalidates work in flight; timeout and retry work. Regression found and fixed: re-requesting the same key during the debounce used to cancel the search for good.
- **Contrast**: 39 token pairs per theme (78 in all) meet WCAG 2.2 AA (4.5:1 for text, 3:1 for component boundaries, state cues and focus).

What the 42 Playwright tests cover (production build; v1.1 added first use, preference cards, target stepper, T5 toggles, three recipe-edit journeys, quick-total sync, theme persistence and pre-paint, system dark, press geometry and a dark-theme axe scan):

- **Projects**: desktop 1366x768, a 683x384 viewport standing in for 200% zoom, phone 375x812 (Chromium), 320x640 touch, iPhone 13 (WebKit).
- **The three journeys**: check a setup, plan from a budget, reach a target with easy vs cheapest (the target is kept).
- **Scenarios**: A01, A08, A10, A11 (suffixes, paste, the incomplete `1.`, Escape, `-2`, `1e309`), A12, A13 (corrupt data and newer-schema data), A14/A15 (shortfall named, target kept, closest within budget), A16 (blocked images give text fallbacks).
- **Interaction**: a keyboard-only pass (picker, ownership, target, Ctrl+Z); the crosspath editor switches main path in one tap and announces the change.
- **Layout and accessibility**: axe WCAG 2.2 AA scans of three states on desktop, phone, 320px and WebKit; no horizontal overflow with a long recipe and an open editor; the mobile result bar hides for a focused input or an open editor and jumps to the plan.

## Measured performance (v1)

| Measure                                                                                                                  | Result                                                              |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Input to updated degree (desktop Chromium, 5 samples)                                                                    | 2.9 to 8.1 ms                                                       |
| Input to settled plan, including the 120 ms debounce, worker search and render                                           | 250 to 405 ms                                                       |
| Worst realistic search (Ace, Impoppable, cost-by-degree view, 10 owned towers, 3 extra T5s, totems, extra pops), in Node | 979 ms, `complete`                                                  |
| Main-thread JS                                                                                                           | 402.7 kB (122.4 kB gzip). React DOM is the largest part, zod second |
| Worker JS                                                                                                                | 142.4 kB                                                            |
| CSS                                                                                                                      | 17.8 kB (4.1 kB gzip)                                               |

The search runs in a Web Worker, so typing and scrolling never wait for it.

## Solver completeness

Exact under the model for the stated option set on Medium, Hard, Impoppable and CHIMPS. The status is `best-found` (shown in the UI) in two cases:

- **Easy difficulty.** Some prices are a $5 interval, so the cheapest route can be off by a few dollars. The degree is still guaranteed.
- **Memory guard.** More than about 32 MB of existing-tower upgrade layers trims which owned towers are considered for upgrades. No realistic setup reached it in testing.

Only a `complete` search reports a target as unreachable.

## Failed

None at the time of writing.

Friction and defects found while exercising the app, all fixed:

- No plan ever appeared: the solver client's debounce bug.
- The planned slider leaked into plan validation.
- Mobile header wrapping onto a third row.
- Horizontal overflow at 320px.
- Faded fallback text failing contrast (2.1:1).
- The sticky result bar covering the editor, then shifting layout when it appeared.
- Duplicate accessible names for the "Target" buttons.

## Outstanding

| Item                                | Why                                                                                                                                                                                                 | What closes it                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Two upgrade icons not vendored**  | Buccaneer Faster Shooting and Double Shot were not in the saved browser folder; the CDN refuses scripts. Text fallbacks are shown                                                                   | Open `docs/verification/icon-download.html` in a browser, save it, run `pnpm assets:fetch --from <folder>` |
| Icon pipeline in progress elsewhere | During this revision another session extended `scripts/assets/fetch-icons.mjs` and `src/ui/assets.ts` to tier portraits (463 expected). That work is not part of this report and was left untouched | Finish and review that change on its own                                                                   |
| Contact sheet review                | `docs/verification/asset-contact-sheet.html` was generated but not reviewed icon by icon by a person                                                                                                | Look through it once                                                                                       |
| **In-game probes P1 to P5**         | No game access here                                                                                                                                                                                 | `docs/GAME-PROBES.md`; results go to `tests/fixtures/game-observed/`                                       |
| v58.2 price changes                 | No v58.2 export; the patch notes could not be retrieved (Reddit blocks automation; the wiki has no 58.2 section)                                                                                    | Read the notes, or wait for the next export                                                                |
| CI on GitHub                        | No remote; the workflow is written but has never run                                                                                                                                                | Push to GitHub                                                                                             |
| Observed first-use study            | Only scripted journeys were run, for v1 and v1.1; no real first-time user was observed, so the effort table counts taps, not observed behaviour                                                     | Watch 2 or 3 players do the three journeys                                                                 |
| Real devices                        | Phones were emulated; the on-screen keyboard, safe areas and touch press feedback were not tested on hardware                                                                                       | Test on one iOS and one Android phone                                                                      |
| Firefox                             | Not in the Playwright matrix. Layout relies on `:has()` and container queries (Firefox 121+ and 110+)                                                                                               | Add a Firefox project                                                                                      |
| Not built (P1 in the handoff)       | Shareable URL, saved scenarios, offline reload, per-tower pops, per-player co-op cash                                                                                                               | Future work                                                                                                |
