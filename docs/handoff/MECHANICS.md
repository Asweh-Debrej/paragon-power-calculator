# Mechanics — versioned contract

## Evidence and status
Official v57.0 notes establish three changed caps: ordinary tier contribution 0 (previously 10,000), cash 80,000 (60,000), damage 125,000 (90,000). The rendered extracted game-data file agrees and supplies the threshold array and conversion/scaling constants. v58.0–58.2 patch notes reviewed; no replacement of these three caps found. This is not proof of every v58.2 runtime behavior. Pin a game-version/commit export. Do not use the stale raw URL blindly (it returned old caps during review).

## Degree and power
Let `C` be the applicable Paragon price basis, `S` the eligible paid sacrifice cost, `I` the final cash injection, `D` qualifying damage/pops, `G` qualifying bonus income, `E` legal extra T5 count beyond three, `T` placed eligible totems.

Candidate arithmetic before runtime rounding:
```
damagePower = min(125000, (D + 4*G) / 180)
cashPower   = min(80000, 20000 * (S + I/1.05) / C)
extraPower  = min(50000, 6000 * E)
totemPower  = 2000 * T
power       = min(200000, damagePower + cashPower + extraPower + totemPower)
degree      = largest d in [1,100] with requirements[d-1] <= power
```
- Use the shipped extracted thresholds, not a fitted cubic. Degree 1 = 0; Degree 2 = 2,000; Degree 80 = 120,115; Degree 81 = 123,364; Degree 82 = 126,670; Degree 100 = 200,000. **125,000 alone is Degree 81.** Cash alone at its cap is Degree 65. 22.5M pops or $5.625M qualifying income maxes the shared category. With max cash, 21.6M pops suffices for Degree 100 under this model. Max cash and damage sum to 205,000 before the final cap.
- Candidate slider limit is 4.2*C (max cash power from slider alone). Verify displayed endpoint, step size and behavior when placed cash already contributes. Useful slider may be lower; avoid spending beyond target/cap. No automatic assumption that all injected cash converts.
- The upgrade purchase itself and the three baseline required T5s do not add investment power; they do contribute qualifying damage/income. Ordinary tier count adds zero, but paid ordinary tower cash still counts. Totems have no separate mathematical category cap; practical supply and total cap still apply.
- Do not conflate actual displayed pops with arbitrary bloon count or all money earned in a run. Qualifying bonus income is tower-specific. Verify attribution for sub-towers, traps, ability payouts, buffs, transformation/rebuy and co-op. Do not double-count ordinary pop income. Use a user-entered qualifying total with explicit estimate mode until the per-upgrade rules are verified.

## Unresolved — verify before exact mode
| Issue | Working approach | Required evidence |
|---|---|---|
| Integer/float rounding | Candidate floor per category, exact rational arithmetic where practical | In-game threshold probes, including fractional contributions and mixed sources |
| Sacrifice T5 cash | Community sources disagree: three cheapest excluded vs all T5 excluded. Treat extra-T5 cash as unresolved; do not claim exact if it matters | Controlled extra-T5 test with same pops and no slider; varied crosspaths and paid prices |
| Price basis C | Standard difficulty price estimate | Determine displayed/actual/reference price basis under discounts, boss and challenge multipliers |
| Difficulty pricing | Typical Easy 0.85, Medium 1, Hard 1.08, Impoppable 1.2 | Per-purchase rounding/discount order; verify official costs or export exact price table |
| Slider bounds | 4.2*C upper-bound model | Game endpoint/step, already-filled cap, exact inverse |
| Hero/MK/co-op | Rule-aware eligibility, no generic extra-count assumption | Confirm per-player ownership, path limits and actual exceptions; see below |
| Totems | Community-reported 2,000 power each | Verify price, stock, hero level, restock, consumption and mode-specific availability |

If facts are missing, show a compact “Estimate” with the specific limitation; where possible show a bounded degree range. Never substitute an unsupported assumption silently. Do not offer a guaranteed recommendation that relies on unresolved mechanics; restrict to verified conditions or mark the plan accordingly.

## Legality
- Normal crosspath: three integer tiers 0–5; at most two nonzero paths; only one path may exceed 2. A legal ordinary build has max tier <=4 (49 paths including 000). T5 path can have one secondary path at tier 1 or 2 (15 total T5 configurations). Enumerate from rules, not a freeform 0–5 slider.
- All three distinct T5 main paths must exist to create a Paragon. Only one Paragon per family at a time; it absorbs eligible towers of that family across players. Track which towers and owners actually exist. Do not suggest illegal duplication or ignore tower/upgrade bans.
- Extra T5 normally possible through co-op, Dart Master Double Cross (extra Crossbow Master when MK enabled), Ice with Silas level 13+ (verify exact allowed duplicates, interaction with co-op). Do not extrapolate a global count formula without verifying per-path/player restrictions. Cap effective extra-T5 power at 50,000; legal extra towers beyond useful power can exist.
- Geraldo level 20 unlocks totems; distinguish already placed from purchaseable stock and future restocks. Co-op hero availability is per player. No totem generation from arbitrary heroes. CHIMPS disables MK and income generation; do not recommend restricted resources. Respect actual game mode restrictions, ownership, cash transfer and placement availability. Event caps/bans vary; expose manual overrides with explicit scope. No Paragon Boost/perks/mods unless a separately verified profile supports them.
- A price of zero, custom rules or inconsistent counts are unsupported in the vanilla model; do not divide by zero or claim a valid plan.

## Scaling / target suggestions
Extracted constants: damage +1% per degree and flat +1 per 10 degrees; pierce +1% and +0.1 per degree; attack cooldown term uses 50; Boss multiplier adds 25% per 20 degrees. Treat exact Degree 100 and stat rounding as special cases; verify application per attack/ability (not every modifier or attack scales identically). Boss milestones 20/40/60/80/100 are useful candidates, not universal optima. Do not estimate real DPS from degree alone or invent a Paragon-specific breakpoint. Use measured/verified attack data for any performance-per-dollar claim; otherwise label the result as cost/effort/degree tradeoff.
