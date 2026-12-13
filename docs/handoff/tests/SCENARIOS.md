# Application regression scenarios

Implementation-facing acceptance fixtures. Run against the delivered application; these are not executed app tests. All numeric examples use the included candidate Medium Dart profile unless stated otherwise.

| ID | Setup / action | Expected result |
|---|---|---|
| A01 | No towers, no pops, target D1, Medium Dart | Missing 500/050/005 requirements; baseline purchase estimate $245,415 ($95,415 towers + $150,000 Paragon), no other contributions. |
| A02 | Own 500 and 050 at their listed prices; target D1 | Buy 005 for $24,615 plus Paragon; $174,615 needed now; historical $70,800 excluded from budget. |
| A03 | All three required T5s owned, no contributions; budget $149,999 | No affordable Paragon. Hypothetical D1 is not a feasible purchase. |
| A04 | All required T5s owned; $150,000 budget | D1 feasible with no extra resources. |
| A05 | Enter 22.5m eligible pops with zero other contributions; then 30m | Candidate D81 in both, original 30m retained, excess damage power available in details. |
| A06 | All T5s owned, switch from itemized $10k eligible paid cost to quick-total $10k | Cash counted once; no duplicate $20k contribution. Switching back restores or explicitly reconciles itemized state. |
| A07 | Existing owned tower with actual paid cost; change difficulty | Historical cost unchanged; planned cost recomputed; assumptions and applicable rules updated. |
| A08 | Apply hypothetical recipe, switch preference, undo | Original inventory and shared resources unchanged until explicit recorded execution; undo restores entire relevant state. |
| A09 | Start slow search A; modify budget to B; B completes before A | Only B shown; A ignored even if it reports success/error after B. Stale apply impossible. |
| A10 | Set budget blank, then 0; target blank, then 1 | Four states remain distinct after reload. Zero funds never becomes unrestricted. |
| A11 | Edit `1.5m`, paste `250,000`, type `1.`, then Escape; attempt `-2`, `1e309`, `2.5` tower count | Valid normalized values; incomplete draft editable; Escape restores previous committed value; invalid values rejected with local feedback, no misleading degree. |
| A12 | Change Paragon during pending search; return | Own family state restored, other family's counters never copied; shared resource settings unchanged. |
| A13 | Simulate invalid JSON, failed write, unknown schema, old supported schema | App opens safely, preserves recoverable original, informs user once; migration produces validated state or explicit failure. |
| A14 | MK off with duplicate Crossbow Master; banned upgrade; unavailable new totem | No guaranteed legal recipe includes restricted action. Unverified rule combinations marked unsupported/estimate. |
| A15 | 320px viewport, mobile keyboard open, long Paragon name, 40 grouped towers | Inputs/results reachable; no horizontal overflow or obstructed focus; grouped list and accessible controls. |
| A16 | Block image request; corrupt a threshold profile; reload with old cache | Text fallback for artwork only; invalid rules fail closed; no mixing rule versions. |
| A17 | Same explicit target, easy vs cheapest (see solver-small.json) | Both preserve target/constraints; visible cash/placement difference; result replays in forward engine. |
| A18 | Restricted exact search finds nothing; interrupted search finds nothing | Only complete search may prove infeasibility. Interrupted case reports unknown/best found, not impossible. |

## Test notes
- A01/A02 arithmetic assumes the supplied undiscounted Medium price snapshot; replace expectations only with reviewed, versioned evidence. Existing T5 paid costs do not contribute in these three-baseline cases.
- Add independent game-observed fixtures for runtime-specific mechanics before calling results exact. See ACCEPTANCE.md.
- Record browser/device, rule profile, fixture, expected/actual result, outcome and evidence. Include failed and untested cases, not only passes.
