// Downloads the exact game-export files the profile needs, pinned to one commit.
// Output: data/cache/<sha>/... plus manifest.json with sha256 per file.
// Network is needed only when the cache is missing; reruns verify hashes.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { EXPORT, cacheDir } from './source.mjs';

const RAW = `https://raw.githubusercontent.com/${EXPORT.repo}/${EXPORT.commit}/`;
const API = `https://api.github.com/repos/${EXPORT.repo}/git/trees/${EXPORT.commit}?recursive=1`;

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function download(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'paragon-planner-data-script' } });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status === 404) throw new Error(`404 for ${url}`);
    await new Promise((r) => setTimeout(r, 500 * attempt));
  }
  throw new Error(`Failed to download ${url}`);
}

const root = cacheDir();
const files = {};

async function getFile(path) {
  const local = join(root, path);
  let buf;
  if (await exists(local)) {
    buf = await readFile(local);
  } else {
    buf = await download(RAW + path.split('/').map(encodeURIComponent).join('/'));
    await mkdir(dirname(local), { recursive: true });
    await writeFile(local, buf);
  }
  files[path] = { sha256: sha256(buf), bytes: buf.length };
  return JSON.parse(buf.toString('utf8').replace(/^\uFEFF/, ''));
}

async function main() {
  await mkdir(root, { recursive: true });
  const treePath = join(root, '_tree.json');
  let tree;
  if (await exists(treePath)) {
    tree = JSON.parse(await readFile(treePath, 'utf8'));
  } else {
    const buf = await download(API);
    tree = JSON.parse(buf.toString('utf8'));
    if (tree.truncated) throw new Error('Git tree listing truncated; cannot enumerate configs reliably.');
    await writeFile(treePath, buf);
  }
  const paths = tree.tree.map((t) => t.path);

  const families = paths
    .filter((p) => /^Upgrades\/[A-Za-z]+ Paragon\.json$/.test(p))
    .map((p) => p.slice('Upgrades/'.length, -' Paragon.json'.length))
    .filter((id) => paths.includes(`Towers/${id}/${id}-500.json`));

  await getFile('paragonDegreeData.json');
  await getFile('textTable.json');
  for (const mod of ['Easy', 'Medium', 'Hard', 'Impoppable', 'Clicks']) await getFile(`Mods/${mod}.json`);
  await getFile('GeraldoItems/ParagonPowerTotem.json');
  await getFile('Towers/ParagonPowerTotem/ParagonPowerTotemTower.json');

  const configs = {};
  for (const id of families) {
    await getFile(`Towers/${id}/${id}.json`);
    await getFile(`Upgrades/${id} Paragon.json`);
    configs[id] = paths
      .filter((p) => p.startsWith(`Towers/${id}/${id}-`) && /-\d{3}\.json$/.test(p))
      .map((p) => p.slice(-8, -5))
      .concat('000')
      .sort();
    for (const top of ['500', '050', '005']) {
      const tower = await getFile(`Towers/${id}/${id}-${top}.json`);
      for (const name of tower.appliedUpgrades) {
        const candidates = [`Upgrades/${name}.json`, `Upgrades/${name.replace(/:/g, '')}.json`];
        const hit = candidates.find((c) => paths.includes(c));
        if (!hit) throw new Error(`No upgrade file for "${name}" (${id})`);
        await getFile(hit);
      }
    }
  }

  const manifest = {
    repo: EXPORT.repo,
    commit: EXPORT.commit,
    label: EXPORT.label,
    families,
    configs,
    files,
  };
  await writeFile(join(root, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(
    `Fetched ${Object.keys(files).length} files for ${families.length} Paragon families at ${EXPORT.commit.slice(0, 12)}.`,
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
