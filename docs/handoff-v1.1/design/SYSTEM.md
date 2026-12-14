# Visual system v1.1 — playful, tangible, refined

## Art direction
A game companion, not a SaaS dashboard or a sterile admin panel. Light: cool sky-blue surfaces with deep blue ink and a sunny accent. Dark: layered slate-blue surfaces with warm gold actions and soft teal support. Authentic BTD6 portraits and upgrade icons carry the personality. Study BTD6 item selection, Destiny Item Manager, OSRS DPS Calculator and mature productivity interfaces for clarity and craft, not templates to clone.

## Approved themes
| Role | Playful Workshop / Light | Game Companion / Dark |
|---|---|---|
| Canvas | #EDF3F8 | #202C38 |
| Tinted surface | #D3E4F2 | #354656 |
| Main ink | #203C55 | #F1EBE1 |
| Primary action | #286CA9 | #F4C478 |
| Primary action ink | #FFFFFF | #293139 |
| Decorative accent | #F3C468 | #85B9AE |

`tokens.css` provides extended semantic pairs, surfaces, focus and raised-control colors. Do not use decorative colors as normal text without checking contrast. The original light muted swatch #61788A is retained for decorative use; a darker text token protects readability. Preserve the palette identity; refine shades as needed for accessible contrast and real artwork. Theme switching should follow system preference initially, support an explicit override and persist without resetting the workspace or flashing the wrong theme.

## Form and craft
- Use a friendly, legible sans with confident medium/semibold weights and tabular numbers. Start around 15–16px working text, 13–14px labels, 22–28px meaningful titles and 32–40px primary degree. Avoid tiny gray captions; use a clear hierarchy, not all-large headings.
- Use a 4px spacing rhythm flexibly. Compact related controls; give major tasks breathing room. Avoid dead whitespace, uniformly padded cards and unnecessary dividers. Make the layout stable as data changes.
- Favor softly shaped filled controls, distinct recessed input wells and deliberate surface layering. 8–12px control radii and 12–18px panel radii are starting points, not rules. Avoid both squared thin-outline form controls and all-pill styling.
- Depth, gradients, subtle texture, illustration and restrained motion are welcome when they strengthen identity, orientation or affordance. Use quiet canvas surfaces and controlled accents so icons and data stay legible. No arbitrary glows, glass effects, decorative chart filler or repeated badges.

## Pressable signature
Use a solid button face above a visible darker lower edge (about 3–4px on prominent actions). The face should appear to move toward the base on press; preserve hit area and layout with transforms/paint rather than resizing. Use a consistent focus ring, clear hover, active and disabled treatments. A lower edge is a functional cue, not a mandatory shadow on every control.
- Primary actions: raised, filled, unmistakable; label with a familiar icon where useful. Secondary actions: softer raised or tinted treatment, distinct from static content.
- Selected segmented option: clearly seated/selected, not just colored; use an accessible selected state and stable group geometry. Unselected options still look operable. Read-only facts must not masquerade as buttons.
- Numeric inputs: recessed or contrasting filled wells; visible editable value, label and unit; strong focus without default thin outlines everywhere.
- Use keyboard, touch and pointer feedback equally. Press travel should be brief (roughly 1–3px), avoid bounce or lag, honor reduced motion. No hover-only affordance. Reserve pressed styling for actual actions, not result cards.
- `component-study.html` is an interactive style sketch of both themes, not a layout mockup or an app implementation. It intentionally contains no fake game artwork; acquire actual assets in the app.

## Domain components
| Component | Design intent |
|---|---|
| Paragon picker | Real portrait, name and price; visual roster, clear current selection; avoid long dropdown lists. |
| T5 requirements | Three authentic upgrade icons with paths and clear owned/missing states; quick own-all and individual toggles, no dashed placeholder tiles in release. |
| Tower / crosspath | Game-familiar upgrade icons, path identity, grouped quantity, price and inline edit. Legal choices only; direct path switching. |
| Stepper / quick-add | Large, easy repeat controls with direct numeric entry; tactile plus/minus, no tiny click targets. |
| Goal / preference | Budget and target are independent; easy/cheapest/balanced controls concise, accessible and visibly selected. |
| Result / recipe | Degree, cash needed now and executable build first; compare actual savings/effort; avoid KPI card stacks. |
| Detail / constraints | Short local disclosure with important limitations visible at point of decision; not walls of help text. |

## Assets and accessibility
Use genuine Paragon, base/upgrade and totem artwork from verified local files; maintain aspect ratio, consistent optical size, sensible fallbacks and attribution/reuse checks. No generated stand-ins, initials or runtime hotlinks as the final identity. UI text in concise English. Use normal sentence case and familiar game terms; short actionable feedback instead of repeated captions. WCAG 2.2 AA, including 4.5:1 normal text, 3:1 large text and essential non-text UI cues/focus, meaningful semantics and non-color state cues. Target 40–44px desktop frequent controls and at least 44px touch targets where practical; test 320px widths, 200% zoom, reduced motion and keyboard-only use. Use native semantics or accessible equivalents. All colors, assets and component states must be reviewed in both themes at normal browser zoom.
