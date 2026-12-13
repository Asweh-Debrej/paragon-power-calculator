# Recommendations

## Objective contract
Separate goal, preference, constraints. Changing preference must not change an explicit target or budget.

| Goal | Outcome |
|---|---|
| Exact target requested | Reach at least target, report actual achieved degree; avoid unnecessary overshoot where possible. |
| Budget only | Offer highest reachable degree and meaningful cheaper/easier alternatives. |
| Target + budget | Find feasible routes within budget; if none in a completed search, show closest legal result and shortage; an interrupted search cannot prove impossibility. |
| Neither | Show useful target candidates and actual required cash/effort; do not invent a budget. |

Preferences are transparent priorities, not arbitrary degree multipliers:
- **Easy:** minimize new placements, upgrade actions and required grinding; prefer slider when saving a little cash would require much more effort. Show the actual tradeoff. Distinguish time/restock from click count.
- **Cheapest:** minimize incremental cash for the same target, subject to constraints; break ties by effort. Do not treat grinding/totems as free if unavailable or not yet earned.
- **Balanced:** pick a non-dominated compromise using explicit marginal savings/effort; avoid a hidden 90% target or opaque weighted score. Show nearby alternatives or allow a user-selected tolerance. 
- **Highest degree:** a goal, not a competing preference; use cash/effort to break ties. Keep the target fixed when choosing a route.

## Search space and feasibility
- Start from actual owned towers and resources; cover missing T5 paths, upgrades of owned towers, legal additional copies, ordinary tower mixtures, slider, available totems and allowed future grinding. Do not assume future pops are attainable just because a number fits the formula. Additional income/grinding is a user-provided capacity, not a simulated farming promise.
- Count purchase/upgrades, new placement, stock/restock, player ownership, mode bans, unlocks and tower limits separately. If space is unknown, call it out; do not imply map fit. Budget includes upgrade and slider; use remaining funds, not historical spend. No silently fixed limit (e.g. 12/60 towers) or hidden cap on search candidates.
- Search non-dominated combinations of degree, incremental cash, effort (placements/actions), extra damage/income, totem purchases/time. A plan is dominated only if another feasible plan is at least as good in all compared dimensions and strictly better in one. Equal-degree alternatives can be substantially different builds.
- Prefer a bounded exact search / integer optimization when feasible; a dynamic program over discrete cost/slots, branch-and-bound or another approach is acceptable. Derive finite bounds from caps, budget, legal stock and dominance, not an arbitrary count. Do not discretize so coarsely that a threshold can be missed. Deduplicate identical plans and stable-sort ties. Avoid expanding an unlimited totem supply. If approximate search is necessary, state its limitation and label “best found,” never “cheapest possible.”
- For every candidate, run the same forward engine and legality/cost validator as the calculator. Inverse slider estimates must be rounded up to a legal increment, then rechecked; never accept a result only from inverse math. Compare against exhaustive enumeration on small cases; test that relaxing a constraint cannot lower the best reachable degree.

## Result contract
A recommendation includes actual degree and target status, required T5 checklist, each new tower/upgrade (icon, path, quantity, owner if relevant, cost), final slider amount, additional damage/income, new totems and any availability/time condition, cash needed now, cash remaining when budget is set, power breakdown on request. Group identical builds. Show a concise reason only if useful: “Save $4,137 by placing 8 more towers.” Never imply guaranteed performance or placement fit. No long strategy paragraphs.

## Degree choice without a target
Evaluate feasible degree/cost/effort frontier. Include meaningful milestone candidates (Boss 20-step breakpoints only if Boss context is relevant), low-effort plan, best affordable degree, and practical alternatives that improve cost/effort materially. Prune redundant results; show one primary result plus a short comparison. “Worth it” is contextual; until validated combat profiles exist, call recommendations “degree value” or “cost/effort,” not “best DPS.”

## Why this matters
In v57+, ordinary upgrade tiers give no power and slider costs only 5% more than equivalent placed investment. Unnecessary spam is often a bad trade. At Medium Apex Plasma Master, target D20 from three owned T5s and zero other contributions: 11,032 power, $86,877 candidate slider, versus $82,740 theoretical placed-cash floor (not necessarily an achievable tower mix); $4,137 maximum saving before tower discreteness. Excludes $150,000 upgrade. Use that kind of concrete comparison, not preset tiers or arbitrary scores.
