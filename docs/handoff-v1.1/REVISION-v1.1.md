# v1.1 — visual craftsmanship and interaction upgrade

Revise the existing working v1 application, not the historical prototype. The owner approves Playful Workshop (light) and Game Companion (dark). Keep the current information architecture wherever it works. The screenshot in `reference/current-v1.webp` is the negative reference: a 90%-zoom view of the existing app, not its source code.

## Why
The current interface looks like a dated administrative form: thin outlines everywhere, dashed T5 boxes, tiny low-weight type, missing artwork, a monotonous table and weak action hierarchy. The underlying layout is not the primary complaint. Minimalism was interpreted as austerity; eliminating generic AI styling must not eliminate warmth, craft, decoration or perceived ease of use.

## Outcomes
- A cohesive, inviting game companion in both approved themes; authentic BTD6 artwork anchors its identity.
- Controls look pressable before interaction. Raised action faces with a visible lower edge/base and convincing pressed feedback are a preferred signature, not decoration on every surface.
- Find a useful build with little typing, few decisions, no tutorial and no repeated work. Make plans actionable and editable, not reports.
- Keep visual copy concise. Use one meaningful action hierarchy and expose technical details on demand. Never hide essential feasibility/estimate warnings.
- Preserve all verified mechanics, data, state, optimization and accessibility contracts; do not regress the existing app to the old handoff snapshot.

## Scope and precedence
`design/SYSTEM.md`, `design/tokens.css`, `INTERACTION-v1.1.md` and `tests/V1.1-ACCEPTANCE.md` supersede earlier visual/interaction prescriptions. The previous engineering handoff remains included for context. The current app screenshot reports a v58.1 game export; the included older candidate dataset targets v58.2 and is not a replacement for the current app's pinned, better-verified data. Compare evidence before changing any profile. No current application repository was supplied here; inspect it in Claude's workspace first. Do not rewrite working logic just to restyle it. Resolve any conflicts explicitly.

This is an application release revision (v1.1), not a new BTD6 version. Both themes are required. The approved palette direction is fixed; component geometry, implementation and secondary colors remain open to informed design judgment.
