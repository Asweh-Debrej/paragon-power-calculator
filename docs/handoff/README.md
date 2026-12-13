# Paragon Planner — implementation handoff

**Target:** vanilla BTD6 v58.2 (PC/mobile mainline), using the v57 degree rules. Snapshot checked 2026-12-13; engineering revision 2026-12-14. English UI. Single-page web utility.

## Read in order
1. `PRODUCT.md` — intended experience, scope and state.
2. `MECHANICS.md` — evidence, formulas, limits and unresolved cases.
3. `OPTIMIZER.md` — recommendation contract and objectives.
4. `design/SYSTEM.md` and `design/tokens.css` — visual and interaction baseline.
5. `ARCHITECTURE.md` — shared domain, state ownership, solver orchestration.
6. `EDGE-CASES.md` and `UX-HARDENING.md` — error handling and recovery.
7. `DEVELOPMENT.md` and `DATA-LIFECYCLE.md` — tooling, tests, updates and migration.
8. `tests/ACCEPTANCE.md` and `tests/SCENARIOS.md` — release gates and regression scenarios.
9. `SOURCES.md` — provenance and acquisition tasks.
10. `CLAUDE-PROMPT.md` — implementation brief.

## Included data
- `data/degree-profile.json`: 100 thresholds from an extracted game-data table; v57 constants corroborated by official notes.
- `data/prices-medium.json`: 14 families × 17 prices (238 numbers), checked against the December 2 community snapshot; **not game-verified**.
- `data/asset-manifest.json`: candidate icon URLs and required asset inventory; no actual image binaries.
- `tests/degree-boundaries.csv`: 200 integer lookup cases; `tests/model-cases.json`: arithmetic cases for the candidate model.
- `tests/solver-small.json`: 8 bounded candidate-model optimization cases; `tests/check_handoff.py`: executable consistency checks (Python 3, standard library).
- `reference/`: previous working prototype and screenshot, provided as a negative/functional reference only. Do not inherit its UI or treat its calculations as authoritative.

## Release blockers
- Pin a current game export and resolve stale raw GitHub content, price discrepancies, exact rounding, discount semantics, extra T5 paid-cost eligibility, legal duplication rules, and slider endpoint.
- Obtain genuine local BTD6 icons and confirm appropriate reuse rights. No placeholder initials in production.
- Run independent in-game checks before claiming exact results. Do not label untested assumptions as verified.

The handoff defines outcomes and a coherent design baseline, not a mandated framework or implementation. Adjust technical and visual decisions when evidence supports a better result.

## Revision validation
Run `python3 tests/check_handoff.py`. The handoff checks pass: 200 boundary rows, 18 arithmetic fixtures, 216 path combinations (64 legal), 8 bounded solver cases, 14 price rows (238 prices) and 14 asset mapping records. Application scenarios are specified, not executed. No new game-runtime, external source, or image-binary validation was performed in this revision.
