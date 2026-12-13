# Edge-case contract

These are release scenarios, not proof of completed implementation. Use MECHANICS.md for the rule evidence and UX-HARDENING.md for interaction behavior. No silent coercion or hidden fallback that produces a plausible but wrong degree.

| Case | Required behavior |
|---|---|
| Empty budget vs $0; empty target vs D1 | Distinct meaning; zero never interpreted as unlimited. |
| Invalid/partial text, negative or fractional count, unsafe integer, Infinity/NaN | Keep draft editable; reject commit; no valid-looking result from stale input. |
| Exact boundary, one below/above, fractional source mix | Use pinned thresholds and verified rounding policy. |
| Source cap exceeded; total >200k | Preserve original input, cap effective power, expose waste on demand. |
| Slider beyond legal maximum or increment | Reject or explicitly correct with user action; useful maximum distinguished from legal maximum. |
| Zero/unknown price, unknown profile/version | No division or fabricated exact result; explain unsupported input. |
| 222/330/555; illegal T5 duplicates; already-created Paragon | Reject infeasible builds; allow switching main path without dead end. |
| Missing 1/2/3 distinct T5s | Include actual missing requirements and costs; hypothetical degree not a purchasable setup. |
| Existing tower upgrade; mixed paid prices; discount/mode change | Incremental cost only, preserve actual historical spend, avoid counting same tower twice. |
| Switching aggregate to itemized accounting | Explicit replace/reconcile; never sum both. |
| Co-op owner unavailable, no transfer, MK disabled, hero/stock unavailable, mode ban | Do not invent ownership/resources; unresolved rules explicitly estimated or excluded. |
| No budget for purchase; target already satisfied | Show exact shortfall or zero *additional sacrifice*; Paragon purchase remains a separate cost. |
| Budget+target infeasible | Preserve target; closest feasible result and shortfall under stated constraints; incomplete search only “not found”. |
| No budget or unknown space | No unlimited-spend recommendation; label unknown placement fit. |
| Zero new slots/grind/totems | Respect hard zero; slider may still work. |
| Equal plans, excess overshoot, saturated power | Deduplicate, stable tie-break, no needless buying; retain meaningful cost/effort alternatives. |
| Rapid context changes; stale worker result | Only latest matching snapshot can publish or apply. |
| Apply twice, undo/reset, switching family | No double consumption or data leakage; atomic recovery. |
| Storage blocked/full/corrupt; unknown schema; failed migration | App still usable, keep recoverable backup, warn once, never erase automatically. |
| Missing or mismatched icon; unavailable dataset | Accessible text fallback for icon; reject invalid rules/data, not fabricated numbers. |
| Offline reload, new build with old cache, imported link | No mixed profile revisions; safe recover/reject, no unverified exact claim. |

Test all combinations that change outcomes, not a Cartesian product of unrelated settings. Include boundary/property tests and small exhaustive solver comparisons; keep actual game observations separate from model-only fixtures.
