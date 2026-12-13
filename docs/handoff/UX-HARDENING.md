# Interaction resilience

The primary journeys and visual baseline live in PRODUCT.md and design/SYSTEM.md. This document covers mistakes, interruption and recovery: comfort includes the cost of fixing an error.

| Surface | Behavior |
|---|---|
| Numeric editing | Keep draft text separate from committed numbers; accept `1.5m`, `250k`, valid comma grouping and paste. Do not reformat on every keystroke or steal caret/focus. Enter/blur commits valid text; Escape restores last value. Empty required value is visibly incomplete, optional blank means unset. |
| Live feedback | Update on valid changes without submit. Label pending/invalid/estimate/hypothetical states in place; reserve layout space. Never present old results as current. Announce meaningful status changes, not every digit. |
| Tower picker | Genuine icons, search only if helpful, direct selection, keyboard and touch support; no modal chain. Return focus to trigger. Provide clear escape from an illegal path selection. |
| Recipe | Group identical towers; distinguish owned, upgrade and buy. Show final slider separately from additional spend. Copy concise executable recipe; compare/preview without mutation. |
| Recovery | Local errors with short actionable fixes. Undo accidental destructive actions and plan application; confirm destructive reset. Preserve unrelated inputs. |
| Constraints | Surface assumptions beside the result, advanced settings on demand. Explain unreachable target with specific resource shortage; offer one-click feasible alternatives without rewriting the target. |
| Long search | Keep controls responsive, show meaningful progress/status, permit cancel/retry; distinguish best found from proven optimum. Never let late response overwrite newer input. |
| Mobile/keyboard | Test actual on-screen keyboard, safe areas, scroll-to-focused input, 320px width, 200% zoom, keyboard-only and touch. Sticky result must not cover content; use no nested scroll trap. |
| Persistence | Restore last valid workspace after reload; if saving is unavailable, continue without blocking and communicate once. Preserve state across family switches and profile changes. |

## Usability gates
- Observe first-use tasks: pick a Paragon, get a budget plan; check current setup; target a degree, compare cheapest/easiest, recover after a mistake. Aim for a first useful plan within 30 seconds; report actual observations, not a fabricated study.
- No compulsory tooltip reading, duplicated input, forced wizard or unnecessary click. A result should answer degree, cost and what to build before explanation. Use brief natural English; put details behind an explicit affordance.
- Measure valid-input feedback on a documented ordinary device/browser (target <100ms typical); no solver-induced blocking of typing/scrolling. Test rapid edits, keyboard navigation, long names, grouped many-tower recipes and large numbers. Report measured timings and any failures; fix interaction defects before polishing.
