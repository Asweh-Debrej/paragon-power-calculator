// Normalizes the pinned export cache into one versioned rule profile.
// Every rule carries a status so the app can tell extracted facts from assumptions.
// Prints a diff against the previous profile and the handoff's community price snapshot;
// unexplained price differences fail the build.
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { EXPORT, ROOT, cacheDir, PROFILE_ID, profilePath } from './source.mjs';

const CHECKED = '2026-12-14';
const ORDER = [
  'DartMonkey',
  'BoomerangMonkey',
  'BombShooter',
  'TackShooter',
  'IceMonkey',
  'SniperMonkey',
  'MonkeySub',
  'MonkeyBuccaneer',
  'MonkeyAce',
  'WizardMonkey',
  'NinjaMonkey',
  'Druid',
  'SpikeFactory',
  'EngineerMonkey',
];

const dir = cacheDir();
const readJson = async (p) => JSON.parse((await readFile(join(dir, p), 'utf8')).replace(/^\uFEFF/, ''));
const exists = (p) =>
  access(p).then(
    () => true,
    () => false,
  );

function costMod(mod) {
  const m = mod.mutatorMods?.find((x) => x.$type.includes('GlobalCostModModel'));
  return m ? m.multiplier : 1;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// Multipliers are stored as exact integer percents so prices use integer arithmetic only.
function pct(multiplier) {
  const p = Math.round(multiplier * 100);
  assert(Math.abs(p - multiplier * 100) < 1e-6, `Multiplier ${multiplier} is not a whole percent`);
  return p;
}

async function main() {
  const manifest = await readJson('manifest.json');
  assert(
    manifest.commit === EXPORT.commit,
    'Cache manifest does not match the pinned commit. Run data:fetch.',
  );
  const text = await readJson('textTable.json');
  const degree = await readJson('paragonDegreeData.json');
  const totemItem = await readJson('GeraldoItems/ParagonPowerTotem.json');
  const totemTower = await readJson('Towers/ParagonPowerTotem/ParagonPowerTotemTower.json');
  const totemBonus = totemTower.behaviors.find((b) => b.$type.includes('ParagonSacrificeBonusModel'));
  assert(totemBonus && typeof totemBonus.bonus === 'number', 'Totem power not found in export');

  const mods = {};
  for (const m of ['Easy', 'Medium', 'Hard', 'Impoppable', 'Clicks'])
    mods[m] = costMod(await readJson(`Mods/${m}.json`));

  assert(
    JSON.stringify([...manifest.families].sort()) === JSON.stringify([...ORDER].sort()),
    `Unexpected Paragon families: ${manifest.families}`,
  );

  const families = [];
  for (const id of ORDER) {
    const tower = await readJson(`Towers/${id}/${id}.json`);
    const paragon = await readJson(`Upgrades/${id} Paragon.json`);
    const upgrades = [[], [], []];
    for (const top of ['500', '050', '005']) {
      const t5 = await readJson(`Towers/${id}/${id}-${top}.json`);
      for (const name of t5.appliedUpgrades) {
        const file = (await exists(join(dir, `Upgrades/${name}.json`)))
          ? `Upgrades/${name}.json`
          : `Upgrades/${name.replace(/:/g, '')}.json`;
        const u = await readJson(file);
        assert(u.path >= 0 && u.path <= 2 && u.tier >= 0 && u.tier <= 4, `Bad path/tier for ${name}`);
        upgrades[u.path][u.tier] = {
          id: u.name,
          name: text[u.LocsKey] ?? u.name,
          cost: u.cost,
        };
      }
    }
    for (let p = 0; p < 3; p++)
      for (let t = 0; t < 5; t++) assert(upgrades[p][t], `Missing upgrade ${id} path ${p} tier ${t + 1}`);
    assert(paragon.IsParagon === true, `${id} Paragon upgrade not flagged as Paragon`);
    families.push({
      id,
      tower: text[id] ?? id,
      paragon: text[`${id} Paragon`] ?? `${id} Paragon`,
      base: tower.cost,
      paragonCost: paragon.cost,
      upgrades,
      configs: manifest.configs[id],
    });
  }

  const thresholds = degree.powerDegreeRequirements;
  const profile = {
    schema: 1,
    id: PROFILE_ID,
    label: `BTD6 v${EXPORT.label} game export`,
    gameVersion: EXPORT.label,
    checked: CHECKED,
    source: {
      repo: EXPORT.repo,
      commit: EXPORT.commit,
      committedAt: EXPORT.committedAt,
      fileCount: Object.keys(manifest.files).length,
      manifestSha256: createHash('sha256').update(JSON.stringify(manifest.files)).digest('hex'),
    },
    versionNote:
      'Export is v58.1 (2026-12-04); it already contains every v58.0 price change listed on the Bloons Wiki balance page (for example Double Shot $325, Shimmer $1,300, Carpet of Spikes $45,000). v58.2 (2026-12-09) has no export, and its patch notes could not be retrieved on 2026-12-14 (Reddit blocks automated access; the wiki has no 58.2 section). The handoff review found no cap changes in 58.0 to 58.2. Price changes in 58.2, if any, are unverified.',
    rules: {
      status: 'extracted',
      thresholds,
      maxPowerFromPops: degree.maxPowerFromPops,
      maxPowerFromMoneySpent: degree.maxPowerFromMoneySpent,
      maxPowerFromNonTier5Count: degree.maxPowerFromNonTier5Count,
      maxPowerFromTier5Count: degree.maxPowerFromTier5Count,
      maxInvestment: degree.MaxInvestment,
      popsOverX: degree.popsOverX,
      moneySpentOverX: degree.moneySpentOverX,
      tier5TowersMultByX: degree.tier5TowersMultByX,
      cashEarnedContributionModifier: degree.cashEarnedContributionModifier,
      paidContributionPenalty: degree.paidContributionPenalty,
      totemPower: totemBonus.bonus,
      scaling: {
        attackCooldownReductionX: degree.attackCooldownReductionX,
        damagePercentPerDegree: degree.damagePercentPerDegree,
        damageIncreasePerDegree: degree.damageIncreasePerDegree,
        damageIncreaseForDegrees: degree.damageIncreaseForDegrees,
        piercePercentPerDegree: degree.piercePercentPerDegree,
        pierceIncreasePerDegree: degree.pierceIncreasePerDegree,
        bonusBossDamagePercent: degree.bonusBossDamagePercent,
        bonusBossDamagePerDegrees: degree.bonusBossDamagePerDegrees,
      },
    },
    pricing: {
      status: 'community',
      note: 'Cost mods are extracted. Impoppable and CHIMPS are Hard-difficulty modes and the mods stack additively (Impoppable 1 + 0.08 + 0.12 = 1.20), matching published Impoppable Paragon prices. Per purchase: floor(cost x multiplier), then nearest $5 (Bloons Wiki price module and cyberquincy agree for Hard, Impoppable and CHIMPS). For Easy the two sources disagree (floor vs ceil before rounding), so Easy prices are an interval.',
      costMods: mods,
      difficulties: {
        easy: { percent: pct(mods.Easy), mods: ['Easy'], interval: true },
        medium: { percent: pct(mods.Medium), mods: ['Medium'], interval: false },
        hard: { percent: pct(mods.Hard), mods: ['Hard'], interval: false },
        impoppable: {
          percent: pct(1 + (mods.Hard - 1) + (mods.Impoppable - 1)),
          mods: ['Hard', 'Impoppable'],
          interval: false,
        },
        chimps: {
          percent: pct(1 + (mods.Hard - 1) + (mods.Clicks - 1)),
          mods: ['Hard', 'Clicks'],
          interval: false,
        },
      },
      sources: [
        'https://bloons.fandom.com/wiki/Module:PricesBTD6 (RoundToFive: floor, then nearest 5)',
        'https://github.com/hemisemidemipresent/cyberquincy/blob/HEAD/helpers/bloons-general.ts (easy: cost - floor(0.15 cost); others: cost + floor(k cost); then nearest 5)',
        'https://bloons.fandom.com/wiki/Apex_Plasma_Master (Impoppable $180,000 = 1.20 x $150,000)',
      ],
    },
    totemShop: {
      status: 'extracted',
      cost: totemItem.cost,
      startingQuantity: totemItem.startingQuantity,
      maxQuantity: totemItem.maxQuantity,
      roundsToReplenish: totemItem.roundsToReplenish,
      amountToReplenish: totemItem.amountToReplenish,
      levelUnlockedAt: totemItem.levelUnlockedAt,
    },
    slider: {
      status: 'assumption',
      step: 1,
      maxPriceMultiple: Math.round(4 * (1 + degree.paidContributionPenalty) * 1000) / 1000,
      note: 'Endpoint and step are not in the export. Recommendations never exceed the cash cap, so they hold whether the endpoint is 4.2 x price or only the remaining useful amount.',
    },
    unresolved: [
      {
        id: 'extraT5Cash',
        summary: 'Whether cash paid for T5s beyond the three required ones counts toward cash power.',
        approach:
          'Range: low excludes it, high includes it (designating the three cheapest T5s as required).',
      },
      {
        id: 'rounding',
        summary: 'Whether each power category is floored, or only the total.',
        approach: 'Range: low floors each category, high uses the exact sum.',
      },
      {
        id: 'slider',
        summary: 'Slider endpoint and step size.',
        approach: 'Assume $1 steps; never recommend slider cash beyond the cash cap.',
      },
      {
        id: 'easyPrices',
        summary:
          'Easy prices: community sources floor or ceil cost x 0.85 before rounding to $5, so some upgrades differ by $5.',
        approach: 'Interval: cash needed uses the higher price, guaranteed power uses the lower one.',
      },
      {
        id: 'discounts',
        summary: 'Discounts, MK price changes and event price rules.',
        approach: 'Unsupported. Users can enter the actual price they paid per tower.',
      },
    ],
  };

  // Cross-check against the handoff community snapshot (Medium).
  const snapshot = JSON.parse(
    await readFile(join(ROOT, 'docs/handoff/data/prices-medium.json'), 'utf8'),
  ).towers;
  const reviewedPath = join(ROOT, 'scripts/data/reviewed-diffs.json');
  const reviewed = (await exists(reviewedPath)) ? JSON.parse(await readFile(reviewedPath, 'utf8')) : {};
  const diffs = [];
  for (const row of snapshot) {
    const f = families.find((x) => x.id === row.id);
    if (!f) {
      diffs.push(`${row.id}: missing in export`);
      continue;
    }
    if (f.base !== row.base) diffs.push(`${row.id} base: snapshot ${row.base}, export ${f.base}`);
    if (f.paragonCost !== row.paragon_upgrade)
      diffs.push(`${row.id} paragon: snapshot ${row.paragon_upgrade}, export ${f.paragonCost}`);
    if (f.paragon !== row.paragon)
      diffs.push(`${row.id} name: snapshot "${row.paragon}", export "${f.paragon}"`);
    for (let p = 0; p < 3; p++)
      for (let t = 0; t < 5; t++)
        if (f.upgrades[p][t].cost !== row.upgrade_prices[p][t])
          diffs.push(
            `${row.id} ${p + 1}-${t + 1} (${f.upgrades[p][t].name}): snapshot ${row.upgrade_prices[p][t]}, export ${f.upgrades[p][t].cost}`,
          );
  }
  const unexplained = diffs.filter((d) => !reviewed[d]);
  for (const d of diffs)
    console.log(`${reviewed[d] ? 'reviewed ' : 'DIFF     '} ${d}${reviewed[d] ? `: ${reviewed[d]}` : ''}`);

  // Diff against the previous committed profile, if any.
  const out = profilePath();
  if (await exists(out)) {
    const prev = JSON.parse(await readFile(out, 'utf8'));
    const changes = [];
    for (const f of families) {
      const p = prev.families.find((x) => x.id === f.id);
      if (!p) changes.push(`${f.id}: new family`);
      else if (JSON.stringify(p) !== JSON.stringify(f)) changes.push(`${f.id}: changed`);
    }
    if (JSON.stringify(prev.rules) !== JSON.stringify(profile.rules)) changes.push('rules: changed');
    console.log(
      changes.length
        ? `Changes vs previous profile:\n  ${changes.join('\n  ')}`
        : 'No change vs previous profile.',
    );
  }

  if (unexplained.length) {
    console.error(
      `\n${unexplained.length} unexplained difference(s) vs the handoff snapshot. Review them and record each in scripts/data/reviewed-diffs.json.`,
    );
    process.exit(1);
  }

  profile.families = families;
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(profile, null, 2) + '\n');
  console.log(`Wrote ${PROFILE_ID} (${families.length} families, ${thresholds.length} thresholds).`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
