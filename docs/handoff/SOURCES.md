# Source register — checked 2026-12-13

Use field-level provenance and a pinned game version. A current-looking website is not proof of runtime accuracy.

| Source | Use / caution |
|---|---|
| [Ninja Kiwi v57.0 notes](https://www.reddit.com/r/btd6/comments/1wzgvfn/bloons_td_6_v570_update_notes/) | Primary evidence for new caps and removal of ordinary tier power. |
| [v58.0](https://www.reddit.com/r/btd6/comments/1yahs1q/), [v58.1](https://www.reddit.com/r/btd6/comments/1ycdr87/bloons_td_6_v581_patch_notes/), [v58.2](https://www.reddit.com/r/btd6/comments/1ygfqxv/bloons_td_6_v582_patch_notes/) | Latest observed mainline patch chain (Dec 9 for v58.2). Degrees of Insight is an in-game prediction aid, limited by previously achieved degree. Patch review found no change to the three v57 caps; does not prove exact runtime behavior. |
| [Extracted game data](https://github.com/Btd6ModHelper/btd6-game-data/blob/main/paragonDegreeData.json) | Rendered main file showed 100 thresholds and new caps. Raw endpoint returned the same thresholds but OLD caps during review; pin a verified commit/export and avoid mixing versions. |
| [Prices.json (Dec 2)](https://wiki.biligame.com/btd6/Prices.json) | Community price table. Included Medium snapshot matches all 14 listed families. Recheck against v58.2 and difficulty/MK/event rules. Source page states CC BY-NC-SA 4.0; review source and asset rights before redistribution. |
| [Bloons Wiki: Paragons](https://bloons.fandom.com/wiki/Paragons) | User-provided HTML snapshot (revision 478698) contains mixed-era rules and inconsistent threshold table; do not copy its formula/table or obsolete sacrifice advice. Its claim of 29.16M damage at cap is wrong under the 180 conversion and 125k cap. Price row for Boomerang is visibly corrupt. Raw saved HTML is intentionally not included because it contains logged-in account metadata. |
| [BTD6 Open Data calculator](https://btd6data.com/tools/paragon), [scaling](https://btd6data.com/tools/paragon-scaling) | Independent comparison; verify version and assumptions, including extra T5 cash treatment and special boosts. |
| [Community calculator rule notes](https://btd6paragoncalculator.org/btd6-paragon-update-57/), [BTD6 Game Wiki calculator](https://btd6game.wiki/tools/paragon-degree-calculator) | Useful comparisons only. Community price sources conflict (e.g. Boomerang, Bomb, Engineer); resolve with game data, not majority voting. |
| [Geraldo](https://bloons.fandom.com/wiki/Geraldo), [Totem](https://bloons.fandom.com/wiki/Paragon_Power_Totem), [Silas](https://bloons.fandom.com/wiki/Silas), [v50 notes](https://www.reddit.com/r/btd6/comments/1n163k9/bloons_td_6_v500_update_notes/) | Hero and stock rules; verify exact current game behavior. |
| [Cyber Quincy](https://github.com/hemisemidemipresent/cyberquincy) | Additional source for tower names/data and comparisons; inspect data version/license. |
| [Upgrade icons](https://bloons.fandom.com/wiki/Upgrade_Icons_(BTD6)), [Spriters Resource](https://www.spriters-resource.com/pc_computer/bloonstd6/) | Asset acquisition candidates; no image bytes included. Verify identity, rights, version; prefer local game-provided assets when permitted. |
| [OSRS DPS Calculator](https://tools.runescape.wiki/osrs-dps/), [Factorio calculator](https://kirkmcdonald.github.io/calc.html) | Interaction references only, not visual templates. |

## Evidence hierarchy
1. Current game runtime tests / verified game exports.
2. Official version-specific patch notes.
3. Version-matched community data and independent checks.
4. Older wiki/prototype — useful leads, never authoritative.

Record source, revision/version, checked date, supported fields and verification status in the implementation. Resolve contradictions explicitly. No source claims to be an exhaustive v58.2 runtime test suite.
