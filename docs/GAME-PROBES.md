# In-game probes

Some Paragon mechanics are not in the game data export. Until they are observed in the game, Paragon Planner shows a degree **range** where they could matter, and every recommendation is built to hold under the pessimistic end. Each probe below settles one open question. Each one takes a few minutes in a normal game.

Record every observation as one JSON file in `tests/fixtures/game-observed/` (format at the end). `pnpm test` then replays it through the calculator. Once a probe is settled, the matching rule in `src/domain/power.ts` or the profile can be tightened, and the range disappears.

## Before you start

- Note the game version (Settings, bottom right) and the platform.
- Use **Medium** unless the probe says otherwise. Do not use Sandbox: its Paragon rules differ.
- Use Monkey Knowledge **Degrees of Insight** to read the predicted degree on the Paragon upgrade button. The preview only goes up to the highest degree you have ever reached with that Paragon. If the preview is capped, buy the Paragon and read the real degree instead, and record `"source": "final-degree"`.
- Pops: open each tower of the Paragon's type, add up the pop counts, and enter the total.
- Take a screenshot of the upgrade panel showing the degree. Put its file name or link in `evidence`.

## P1. Baseline (thresholds and slider)

Confirms that the threshold table and slider maths match the game.

1. Own exactly the three cheapest T5s of one Paragon (for Dart: 5-0-0, 0-5-0, 0-0-5) and no other towers of that type.
2. In Paragon Planner, enter those towers and the total pops. Open **More inputs** and read "Max useful now".
3. Set the in-game slider to the amount the planner shows for the next degree (enter a target one degree above the current one; the cash slider row in the recipe is the amount).
4. Record the degree shown. Then set the slider $50 lower and record again.

Expected: the first reading equals the planner's degree, and the second is one lower.

## P2. Rounding (floor per category or once)

Settles `rounding`. You need pops that are not a multiple of 180.

1. Same setup as P1, with a pop total that leaves a remainder when divided by 180 (most totals do).
2. In the planner, adjust **Cash slider (to check)** until the degree line shows a range such as "Degree 23–24" with "Estimate: power rounding unverified". Use the smallest such slider amount.
3. Set exactly that slider in game and record the degree.

If the game shows the lower number, rounding is per category, which is the current pessimistic rule. If it shows the higher one, power is summed before flooring.

## P3. Cash paid for extra T5s

Settles `extraT5Cash`. Needs a second T5 of the same type: co-op, Master Double Cross (two Crossbow Masters with Dart Monkey), or Silas.

1. Own the three required T5s plus one extra T5. No ordinary towers of that type.
2. In the planner, open Game settings, set **Extra T5s you can place** to 1, and enter the towers (add the extra T5 with **Add towers**) and pops.
3. Leave the slider at 0 and record the degree. If the planner shows a range with "extra T5 cash unverified", the game's number tells which end is right.

## P4. Slider endpoint and step

Settles `slider`.

1. With the three T5s and no other sacrifices, drag the slider to its maximum and record the amount.
2. Note the smallest change the slider allows (for example $1, $5 or a percentage).
3. Repeat with $100,000 of ordinary sacrifices placed and record the maximum again.

The planner currently assumes $1 steps and a maximum of 4.2 x the Paragon price. It never recommends more slider than reaches the cash cap, so its plans are valid under either reading of the endpoint.

## P5. Easy prices

Settles `easyPrices`. Start an **Easy** game and read prices in the tower shop and upgrade panel. Record each one in `notes`.

| Item                                 | Floor rule | Ceil rule |
| ------------------------------------ | ---------- | --------- |
| Wizard Monkey (base)                 | $210       | $215      |
| Boomerang Monkey (base)              | $265       | $270      |
| Dart Monkey Triple Shot (middle 3)   | $380       | $385      |
| Tack Shooter Faster Shooting (top 1) | $125       | $130      |

## Fixture format

```json
{
  "id": "p2-dart-medium-001",
  "probe": "P2",
  "gameVersion": "58.2",
  "platform": "Steam",
  "observedAt": "2026-12-20",
  "family": "DartMonkey",
  "difficulty": "medium",
  "towers": [
    { "path": [5, 0, 0], "count": 1, "paid": null },
    { "path": [0, 5, 0], "count": 1, "paid": null },
    { "path": [0, 0, 5], "count": 1, "paid": null }
  ],
  "pops": 1234567,
  "income": 0,
  "slider": 43210,
  "totems": 0,
  "extraT5Allowance": 0,
  "observedDegree": 24,
  "source": "degrees-of-insight",
  "evidence": "screenshots/p2-001.png",
  "notes": "Slider exactly at the planner's range boundary."
}
```

`paid` is the price actually paid per tower, or `null` for the standard price. Keep failed or surprising observations too: they are the useful ones.
