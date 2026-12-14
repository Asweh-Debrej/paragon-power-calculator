# Product

**v1.1 precedence:** Apply `INTERACTION-v1.1.md` and the revised design system to the current application. The existing workspace remains the starting point.

**Job:** decide what to build next in BTD6: predicted degree, attainable target, and executable sacrifice composition. The player may be mid-game on a second monitor or phone. Optimize for recognition, speed and low mental effort, not feature exposure.

## Core workspace
One page, shared state; no mandatory wizard or Calculate button.
- Context: visual Paragon picker, difficulty, relevant game conditions. Default to Medium, solo, no special modifiers; visibly identify assumptions. Remember user choices. Do not silently assume three T5s are owned.
- Current setup: three individually editable required T5 slots, optional extra towers, aggregated eligible pops/income, existing totems, planned slider. Live predicted degree; mark missing prerequisites as hypothetical, not purchasable.
- Plan: optional budget (cash available now), optional target degree, preference. Show a useful result as soon as a meaningful goal is entered. If both are blank, offer actionable target candidates with costs under current resources; do not imply unlimited funds or guaranteed best degree.
- Result: degree, cash needed now, and actionable recipe. Distinguish already owned, upgrade existing, buy new, buy totems (if available), additional pops/income, final slider amount, and Paragon purchase. Show comparison on demand, not multiple repetitive cards.

## Three journeys
1. **Check degree:** select Paragon → enter total counters / current sacrifices → read degree. Offer a quick total-cost entry as an alternative to building every tower; make the two accounting modes mutually exclusive.
2. **Plan with budget:** select Paragon → enter available cash → inspect recommended degree and recipe. If no existing setup is entered, start from zero ownership with a clear one-action “All 3 T5s owned” shortcut. No invented accumulated pops.
3. **Reach a degree:** select target → compare easiest and cheapest legal routes; budget optional. Preserve target when changing preference. If unreachable, show closest feasible build and specific shortage; do not silently lower the target.

## Interaction requirements
- Visual roster with real icons; compact selected header. Roster opens on demand on narrow screens. Show names on selection and accessible labels throughout.
- Tower editor uses familiar top/middle/bottom paths, tier icons and explicit `2-0-4`. Select legal upgrades directly; prevent illegal crosspaths. Allow switching main path in one intuitive action (do not trap users behind disabled buttons). Preview incremental price. Quick-add common paths, duplicate/edit/remove, quantity stepper and direct number input.
- Parse `250k`, `1.5m`, comma-separated integers and pasted values. Keep caret stable while typing; format on blur. Reject negative, fractional cash/counts and malformed entries, with a local error and no stale valid-looking answer.
- Provide Max for remaining meaningful damage/cash cap, not a blind full-cap value. Preserve actual excess inputs for reporting. No silent clamping. Distinguish slider maximum from useful remaining investment.
- Defaults: no future grinding or unavailable totems; unrestricted placement only when explicitly understood as unknown/no user limit. Show assumed constraints near result. Optional advanced settings (co-op ownership, modifiers, event limits) appear when relevant.
- Preview plans without overwriting inventory. Explicit Apply/Copy, undo changes, confirmed reset. Persist per-family inventory and shared game resources separately. A plan is hypothetical until the user confirms execution; switching families must not consume resources or copy their stats.
- One-click compare preferences; no duplicated input. Show specific tradeoffs (`+$4,137 · 0 new towers`) not generic explanations. Recalculate after input changes without jumping layout or losing focus.
- Mobile: sequential sections with compact result access; do not let sticky output cover controls, keyboard, or safe areas. Desktop: both current setup and plan visible together at normal laptop widths where practical. No fixed-height scroll traps.

## State / accounting
- Per game: version, difficulty, mode, player roster / heroes / MK, shared cash and available totems, restrictions.
- Per family: explicit tower instances or grouped identical towers (path, count, owner, paid cost, existing or planned, qualifying counters). Distinguish one of each required path; track ownership and upgrade feasibility. Aggregate stats only once. Quick-total mode is estimate-only unless all prerequisite/eligibility facts are known.
- Planned slider is not historically spent; final slider is part of cash needed now, not added twice. Base Paragon purchase is separate from sacrifice contribution. Existing T5s can be crosspathed, not automatically new. Use actual historical cost when available, otherwise label standard-price estimate.
- `Cash needed now = missing required T5s/upgrades + other new towers/upgrades + final slider + Paragon purchase + new totems`. Historical spending separately; no fictional refunds. Future grinding may increase cash but do not assume it funds the plan. Existing towers contribute power even though no new cash is needed.
- Totems and budget are shared within a game; plans for different Paragons are independent alternatives, not a joint allocation. Warn if planning multiple purchases without updating shared resources.

## Scope
P0: all 14 Paragons, live degree, legal recipes, preference comparison, accurate versioned data, original assets, responsive keyboard/touch UX. Support vanilla standard rules; expose relevant mode/event restrictions as user-entered constraints, not a claim of automatic map feasibility. Unsupported mods, dynamic event rules, special perks, and unverified discounts must be clearly marked or excluded. P1: shareable versioned URL, saved scenarios, more detailed performance profiles. Not a full combat simulator, map-placement solver or boss kill predictor.
