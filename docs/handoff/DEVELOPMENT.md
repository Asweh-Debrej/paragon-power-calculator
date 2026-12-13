# Development QoL

Keep the implementation small enough to maintain after game patches. Prefer standard ecosystem tooling over custom infrastructure.

- Typed domain contracts (strict mode or equivalent), runtime validation of untrusted JSON/input, pure deterministic functions, one pricing/rules implementation. Lint/format consistently; avoid broad unchecked casts or scattered constants.
- Provide a locked dependency set, documented runtime/toolchain versions and straightforward commands for install, dev, build/preview, lint, typecheck, unit/integration/E2E tests and data validation. Fresh checkout should run without credentials or manual configuration. Do not mandate a specific package manager/framework.
- Include local development scenarios: empty run, three owned T5s, partial ownership, high damage, D100, no affordable upgrade, incompatible event, long recipe, mobile, slow/cancelled search and broken storage/assets. Load fixtures through development-only entry points; never expose debug controls or fake data in production.
- Unit/property tests: parsing, prices, legal paths, degree thresholds, exact arithmetic, caps, monotonicity, cost conservation. Solver: exhaustive small-domain oracle and replay into shared calculator. Integration: state/undo, persistence/migration, worker race/cancellation. E2E: primary journeys, accessibility, mobile and failure states. Seed random tests; save minimized counterexamples.
- Lightweight CI: clean install → data validation → lint/typecheck → tests → production build → browser smoke tests. Fail on regressions; retain useful screenshots and test logs. No deployment complexity unless needed.
- Document architecture decisions and deviations only where useful. Include concise README, reproducible run/build steps, supported rule profiles, source/asset attributions and verification report. No unused abstractions, duplicate data or placeholder TODOs presented as finished features.

## Handoff checks included
Run `python3 tests/check_handoff.py` from the package root. Standard library only; validates the snapshot structure, threshold CSV, candidate arithmetic, and deliberately bounded solver fixtures. This checks handoff consistency, not Claude's future app, runtime game behavior, current prices or rights. Port these fixtures to the application test suite rather than treating the script as a production engine.
