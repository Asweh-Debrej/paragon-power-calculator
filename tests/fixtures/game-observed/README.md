# Game-observed fixtures

Each `*.json` file here is one in-game observation, recorded with the protocol in `docs/GAME-PROBES.md`. `tests/data/game-observed.test.ts` replays every file through the calculator.

A fixture passes when the observed degree is inside the calculator's low/high range. When an unresolved mechanic is settled, tighten the rule in `src/domain/power.ts` and the fixture must then equal the low bound exactly.

Never edit a fixture to match the code. If a fixture fails, the code or the profile is wrong.
