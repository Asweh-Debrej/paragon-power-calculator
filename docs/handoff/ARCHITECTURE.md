# Architecture — local-first, modular SPA

Use a static client-side application. No backend, account, remote database, or mandatory network dependency: this is a private, fast mid-game utility. Choose a maintainable framework/build tool; typed domain code and runtime validation are required, not a particular library.

## Boundaries
| Layer | Responsibility |
|---|---|
| Data | Immutable, validated, versioned rule profile, thresholds, prices, asset mapping and provenance. |
| Domain | Legal paths/ownership, pricing, resource accounting, power and degree; pure functions, no UI/storage/network. |
| Solver | Search feasible plans using domain functions; no copied formulas or pricing logic. |
| Application | State transitions, calculator/solver orchestration, commands, undo and persistence. |
| UI | Input drafts, visual picker, editable inventory, result/recipe and comparison; no independent business logic. |

Dependencies point toward domain/data; presentation cannot become the source of truth. Keep calculation, eligibility, pricing and optimization independently testable. Prefer straightforward modules over generic frameworks, event buses or a large state abstraction.

## State ownership
- Game context: profile ID, difficulty/mode, hero/MK, player ownership, resource pools, restrictions. A solo budget is cash available now; in co-op model per-owner affordability/transfers or label pooled budget as an explicit assumption, never guaranteed feasibility.
- Family inventory: stable IDs, legal paths, quantity, owner, historical paid price (actual or estimated), counters and required T5 coverage. Aggregate counters and per-tower counters are mutually exclusive; never infer pops for newly planned towers. Track an already-created Paragon when relevant.
- Planning: goal, optional budget/target, preference, allowed grinding/placements/totem stock, final slider intent. Missing values are distinct from zero. One active hypothetical plan; compare without mutating inventory or spending resources.
- UI state: transient input strings, focus, picker state, pending status. Derived values (degree, power, cost, suggestions) are recomputed, not persisted as authoritative state.
- Commands are atomic and reversible. Apply a plan to a preview or explicit confirmed inventory transition; preview never spends cash. A recorded purchase updates inventory and applicable shared resources once. Undo/redo restores all affected values together. Changing context invalidates dependent results; never silently reprice historical paid cash.

## Computation contract
- Normalize and validate input once; use one immutable snapshot and rule-profile revision per calculation/search. Return structured validity, missing prerequisites, assumptions, legal limits, cost breakdown, capped/raw contribution and degree. Distinguish hypothetical degree from purchase feasibility.
- Candidate recipes include reproducible actions against stable inventory IDs and an exact snapshot key. Forward-validate every recipe, including cost, legality and target status, before display or apply. Distinguish feasible, infeasible, unsupported, estimate, and incomplete-search outcomes; incomplete search cannot prove infeasibility or optimality.
- Keep arithmetic deterministic; exact integer/rational reference where possible. Profile rounding and legal slider increments explicitly; reject unsafe numeric magnitude rather than quietly losing precision. Candidate fixtures are not runtime evidence.
- Immediate cheap calculation; expensive search off the input-critical path (worker or equivalent). Cancel superseded work, attach request ID and snapshot/profile key, and discard stale responses/errors. Coalesce rapid edits. Never enable apply for a stale plan. Show an honest pending/partial result if needed, without blocking the workspace. Bound resource use and report search limits.

## Persistence and delivery
Persist only schema-validated inputs with schema/data versions; recover gracefully from unavailable/corrupt storage. See DATA-LIFECYCLE.md. Static, reproducible deploy with locally bundled data/icons; core should work without live APIs after loading. Offline reload is a separate tested capability, not implied by client-side architecture. Never trust imported/shared state or inject user strings as HTML. Avoid analytics/telemetry by default.
