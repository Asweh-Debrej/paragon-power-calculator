# Design system — a game utility, not a dashboard

## Direction
Use real BTD6 artwork as the product's visual identity, not an invented logo, gradient or purple theme. Aim for a practical build sheet with direct editing and a readable recipe. The previous prototypes used generic tiles, tiny captions, excessive separators and empty space; do not reskin them. Study the game upgrade panel, OSRS DPS Calculator and Factorio recipe calculators for how they reduce recognition and input effort, not for decorative styling.

## Foundations
`tokens.css` is a deliberately restrained, concrete light-theme starting point. The warm-neutral paper is a background for colorful game icons, not a retro/admin theme; ink is high-contrast, a single blue indicates an interactive selection, green/red have actual status meanings. Use a dark variant only if fully designed and tested. Do not make a theme-switcher a release requirement. You may replace this baseline with a more coherent design if it passes the same acceptance criteria.

- Type: native system sans; 14–15px working text, 13px labels, 24px section title at most, 32px degree and 20–24px key price. Use tabular numerals for comparable values, normal sentence case; avoid ornamental display fonts, all-caps eyebrows and excessive micro-labels. Do not make all headings huge.
- Space: 4px base rhythm (4/8/12/16/24/32). Tight relationships within a tower row; clear separation between unrelated tasks. Not every element receives identical padding.
- Geometry: compact rectangular inputs (4px radius), 1px boundaries only where controls need affordance; no card for each fact. Selected states use a distinct outline plus selected marker, not color alone. Radius may vary for functional reasons (e.g. icon button) but avoid pill overload.
- Depth: flat workspace; shadow only for a floating picker when needed to distinguish layering. Avoid glass, glow, gradients, decorative charts, colored KPI tiles, fake game textures or excessive motion.
- Responsive: content-driven width, two unequal columns when useful, one column when narrow. Avoid squeezing labels or forcing the whole roster into the header. At 320–390px, 44px touch hit areas, one-handed controls, safe-area-aware results. At desktop, target 36–40px controls with sufficient spacing; interactive hit areas at least WCAG 2.2 AA minimum. Respect reduced motion and zoom.

## Component anatomy
| Component | Required design/behavior | Rationale |
|---|---|---|
| Paragon picker | Genuine icon + name + price in selected control; compact visual grid on open; keyboard selection, escape, outside click; full names discoverable | Recognize tower at a glance |
| T5 requirements | 3 real upgrade icons with paths, owned/missing status, cost if missing; edit in place | Makes prerequisites legible without paragraphs |
| Tower row | Main upgrade icon, explicit crosspath, quantity stepper/input, price, accessible edit/remove; group identical rows | Looks like a build recipe, not a form |
| Crosspath editor | Three native path lanes, upgrade icons and tier feedback; show cost, reversible selection; illegal choices disabled with clear reason and easy way to switch main path | Familiar game mental model |
| Numeric field | Persistent label, unit where ambiguous, suffix parsing, inline local error; Max action only where useful | Low-friction data entry |
| Goal & preference | Budget/target inputs; plain segmented/radio-like preference control (short labels, no descriptions by default) | Goal and route independent |
| Result | Degree + cash needed now prominent, then recipe; visible status if estimated/unreachable; comparison as compact expandable table | Answer first, evidence on demand |
| Breakdown | Optional plain rows of source power / cap and overflow, no compulsory progress bars | Technical details only when useful |
| Feedback | Inline error/empty/loading/unsupported states; no disappearing output or unexplained disabled button | Recovery without interruption |

## Assets
- Use authentic Paragon portraits for selection, base/upgrade icons for build actions, and the Paragon Power Totem icon where relevant. Avoid arbitrary initials, emoji, generated artwork, or mismatched icons as the permanent UI. The generic app mark is unnecessary.
- Source candidates are in `data/asset-manifest.json`. Obtain and verify real files and reuse permissions; use local, optimized assets, not brittle runtime wiki hotlinks. Maintain aspect ratio, transparent background and consistent optical size (32–48px in picker; 28–36px in rows). Use a text label if image temporarily fails; release requires the real assets. Do not scrape private data or embed logged-in HTML.
- Use restrained conventional icons for editing, remove, reset, copy and expand; give icon-only controls accessible names and focus indicators. Never use a color swatch as the only path identifier.

## Copy / accessibility
- English, direct and familiar in-game terms: `Pops`, `Cash slider`, `Target degree`, `Cash needed now`, `New towers`. Short statuses: `Missing T5`, `Need $12,400`, `No extra pops`, `Estimate`. Avoid “unlock the power,” repeated headings and explanatory text beneath every input. Use tooltips/expanders for mechanics, not essential constraints.
- WCAG 2.2 AA: 4.5:1 normal text, 3:1 component boundaries/focus and large text when applicable. Keyboard-only operation, meaningful labels and status announcements (debounced, not on each keystroke); accessible grouped controls; no reliance on hover/color alone. Test browser zoom, reduced motion, touch, and errors. Prefer native semantic elements.

## Quality bar
A player should infer the next action without a tutorial. On desktop, the selected Paragon, current degree, goal, primary plan and core recipe are visible without unnecessary scrolling. On mobile, output is easy to reach and inputs remain fully usable. Use real sample data to stress long names, many rows, max numbers and missing prerequisites. Reject a design that simply adds decorative polish to the prototype.
