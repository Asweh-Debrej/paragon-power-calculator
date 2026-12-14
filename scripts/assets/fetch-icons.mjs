// Downloads BTD6 icons from the Bloons Wiki once, verifies them, and vendors small WebP copies.
// Output: src/assets/icons/**.webp, src/data/assets.json (provenance), docs/verification/asset-contact-sheet.html
// Game artwork (c) Ninja Kiwi. Used in an unofficial, non-commercial fan tool with attribution.
import { createHash } from 'node:crypto';
import { access, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT, profilePath } from '../data/source.mjs';

const API = 'https://bloons.fandom.com/api.php';
const UA = { 'User-Agent': 'paragon-planner-asset-script' };
const FETCHED = new Date().toISOString().slice(0, 10);
// paragon and upgrade are the round upgrade icons; paragon-portrait, base and portrait show the
// tower itself, which changes look with every tier on a single path.
const SIZES = {
  paragon: 96,
  'paragon-portrait': 96,
  base: 80,
  portrait: 80,
  upgrade: 80,
  totem: 64,
  cash: 64,
  emblem: 192,
};

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const sha1 = (buf) => createHash('sha1').update(buf).digest('hex');
const decode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
// File name without extension, as wiki titles, CDN URLs and browser downloads all spell it.
const stem = (name) =>
  decode(name)
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/ /g, '_')
    .toLowerCase();
// The CDN URL names the file a redirect resolves to, and browsers save under that name.
const urlStem = (url) => stem(url.match(/\/([^/]+)\/revision\//)?.[1] ?? '');

async function api(params) {
  const url = `${API}?${new URLSearchParams({ format: 'json', ...params })}`;
  for (let i = 0; i < 3; i++) {
    const res = await fetch(url, { headers: UA });
    if (res.ok) return res.json();
    await new Promise((r) => setTimeout(r, 800 * (i + 1)));
  }
  throw new Error(`API failed: ${url}`);
}

async function pageImages(page) {
  const j = await api({ action: 'parse', prop: 'images', redirects: '1', page });
  return j.parse?.images ?? [];
}

async function imageInfo(files) {
  const out = {};
  for (let i = 0; i < files.length; i += 50) {
    const chunk = files.slice(i, i + 50);
    const j = await api({
      action: 'query',
      prop: 'imageinfo',
      iiprop: 'url|sha1|size|mime',
      titles: chunk.map((f) => `File:${f}`).join('|'),
    });
    const norms = Object.fromEntries((j.query.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of Object.values(j.query.pages)) {
      const name = (norms[p.title] ?? p.title).replace(/^File:/, '');
      // A file can exist without its description page (`missing` and `known`); imageinfo decides.
      out[name] = p.imageinfo?.[0] ?? null;
    }
  }
  return out;
}

async function main() {
  const profile = JSON.parse(await readFile(profilePath(), 'utf8'));
  const overrides = JSON.parse(
    await readFile(join(ROOT, 'scripts/assets/icon-overrides.json'), 'utf8'),
  ).files;

  // Case-insensitive lookup of real wiki file names from pages that display the icons.
  const pages = ['Upgrade_Icons_(BTD6)', 'Paragons', ...profile.families.map((f) => `${f.tower} (BTD6)`)];
  const lookup = new Map();
  for (const p of pages)
    for (const img of await pageImages(p))
      if (!lookup.has(norm(img))) lookup.set(norm(img), img.replace(/_/g, ' '));

  const wanted = [];
  for (const f of profile.families) {
    wanted.push({ key: `paragon:${f.id}`, kind: 'paragon', label: f.paragon, candidates: [] });
    wanted.push({
      key: `paragon-portrait:${f.id}`,
      kind: 'paragon-portrait',
      label: f.paragon,
      candidates: [],
    });
    wanted.push({ key: `base:${f.id}`, kind: 'base', label: f.tower, candidates: [`000-${f.id}.png`] });
    f.upgrades.forEach((lane, li) =>
      lane.forEach((u, ti) => {
        // The wiki has portraits for single-path towers only (500-DartMonkey.png), none for crosspaths.
        const digits = [0, 0, 0];
        digits[li] = ti + 1;
        wanted.push({
          key: `portrait:${f.id}:${li}-${ti + 1}`,
          kind: 'portrait',
          label: u.name,
          candidates: [`${digits.join('')}-${f.id}.png`],
        });
        const names = [u.name, u.id, u.id.replace(/^[A-Za-z]+-/, '')];
        const cands = [
          ...names.map((n) => lookup.get(norm(`${n}UpgradeIcon.png`))).filter(Boolean),
          ...names.flatMap((n) => [
            `${n.replace(/\s+/g, '')}UpgradeIcon.png`,
            `${n.replace(/[^A-Za-z0-9]/g, '')}UpgradeIcon.png`,
          ]),
        ];
        wanted.push({
          key: `upgrade:${f.id}:${li}-${ti + 1}`,
          kind: 'upgrade',
          label: u.name,
          candidates: cands,
        });
      }),
    );
  }
  wanted.push({ key: 'totem', kind: 'totem', label: 'Paragon Power Totem', candidates: [] });
  wanted.push({ key: 'cash', kind: 'cash', label: 'Cash', candidates: [] });
  // The game's own Paragon icon, source of the favicon and app icons (scripts/assets/site-icons.mjs).
  wanted.push({ key: 'emblem', kind: 'emblem', label: 'Paragon', candidates: [] });

  const probe = await imageInfo([
    ...new Set(wanted.flatMap((w) => [overrides[w.key]?.file, ...w.candidates].filter(Boolean))),
  ]);
  for (const w of wanted)
    w.file = overrides[w.key]?.file ?? [...new Set(w.candidates)].find((c) => probe[c]) ?? null;
  const unresolved = wanted.filter((w) => !w.file);
  if (unresolved.length) {
    console.error(
      `No wiki file for:\n  ${unresolved.map((w) => `${w.key} (${w.label})`).join('\n  ')}\nAdd them to scripts/assets/icon-overrides.json.`,
    );
    process.exit(1);
  }

  const info = await imageInfo([...new Set(wanted.map((w) => w.file))]);
  const missing = wanted.filter((w) => !info[w.file]);
  if (missing.length) {
    console.error(`Wiki files not found:\n  ${missing.map((w) => `${w.key}: ${w.file}`).join('\n  ')}`);
    process.exit(1);
  }

  // A generic file name can redirect to another tower's icon (Faster Shooting → Tack), so two
  // upgrades resolving to one file is almost always a wrong mapping.
  const owner = new Map();
  const shared = [];
  for (const w of wanted) {
    const url = info[w.file].url;
    if (owner.has(url)) shared.push(`${owner.get(url)} and ${w.key}: ${w.file}`);
    else owner.set(url, w.key);
  }
  if (shared.length) {
    console.error(
      `Several icons resolve to one wiki file:\n  ${shared.join('\n  ')}\nPin the right file in scripts/assets/icon-overrides.json.`,
    );
    process.exit(1);
  }

  // Record exactly what is expected, so files saved by hand can be matched by SHA-1.
  const expected = wanted.map((w) => ({
    key: w.key,
    kind: w.kind,
    label: w.label,
    file: w.file,
    url: info[w.file].url,
    sha1: info[w.file].sha1,
    original: [info[w.file].width, info[w.file].height],
    mapping: overrides[w.key]?.why,
    thumbnail: overrides[w.key]?.thumbnail === true,
  }));
  await mkdir(join(ROOT, 'data/cache/icons'), { recursive: true });
  await writeFile(join(ROOT, 'data/cache/icons/expected.json'), JSON.stringify(expected, null, 2));

  // --from may repeat, so icons saved from several download pages can be combined in one run.
  const fromDirs = process.argv.filter((_, i, all) => all[i - 1] === '--from');
  const fromDir = fromDirs.length > 0;
  const byHash = new Map();
  const byName = new Map();
  for (const dir of fromDirs) {
    for (const name of await readdir(dir)) {
      const buf = await readFile(join(dir, name)).catch(() => null);
      if (!buf) continue;
      byHash.set(sha1(buf), buf);
      byName.set(stem(name), buf);
    }
  }

  // Icons vendored earlier stay recorded when their source is not supplied again: the file must
  // still exist and the wiki original must be unchanged (same SHA-1), or the icon is refetched.
  const manifestPath = join(ROOT, 'src/data/assets.json');
  const previous = JSON.parse(await readFile(manifestPath, 'utf8').catch(() => '{}')).items ?? {};
  const exists = (rel) =>
    access(join(ROOT, 'src/assets/icons', rel)).then(
      () => true,
      () => false,
    );

  const items = {};
  const failed = [];
  for (const w of expected) {
    let buf = byHash.get(w.sha1) ?? null;
    let match = 'sha1';
    if (!buf && !fromDir) {
      const res = await fetch(w.url, { headers: UA }).catch(() => null);
      const got = res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
      if (got && sha1(got) === w.sha1) buf = got;
    }
    if (!buf && fromDir) {
      // Browsers are served a WebP transcode rather than the original, so the SHA-1 cannot match.
      // Accept the file saved under the CDN's file name if its pixel size equals the original's.
      const saved = byName.get(urlStem(w.url));
      const meta = saved
        ? await sharp(saved)
            .metadata()
            .catch(() => null)
        : null;
      if (meta?.width === w.original[0] && meta?.height === w.original[1]) {
        buf = saved;
        match = 'name+size';
      } else if (
        w.thumbnail &&
        meta?.width &&
        meta.height &&
        Math.abs(meta.width / meta.height - w.original[0] / w.original[1]) < 0.01 &&
        Math.min(meta.width, meta.height) >= SIZES[w.kind]
      ) {
        // Opt-in per icon (`"thumbnail": true` in icon-overrides.json): a page may show only a
        // thumbnail of the original. Same name and shape, and at least the vendored size, is as good
        // as the original for that icon's use; recorded as its own match type.
        buf = saved;
        match = 'name+thumbnail';
      }
    }
    if (!buf) {
      const prev = previous[w.key];
      if (prev && prev.sha1 === w.sha1 && (await exists(prev.file))) items[w.key] = prev;
      else failed.push(w);
      continue;
    }
    const [kind, family, tier] = w.key.split(':');
    const rel =
      kind === 'totem' || kind === 'cash'
        ? `${kind}.webp`
        : kind === 'emblem'
          ? 'site/emblem.webp'
          : kind === 'upgrade'
            ? `${family}/${tier}.webp`
            : kind === 'portrait'
              ? `${family}/portrait-${tier}.webp`
              : `${family}/${kind}.webp`;
    const out = join(ROOT, 'src/assets/icons', rel);
    await mkdir(dirname(out), { recursive: true });
    const size = SIZES[w.kind];
    const webp = await sharp(buf)
      .trim({ threshold: 1 })
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 88, alphaQuality: 100 })
      .toBuffer();
    await writeFile(out, webp);
    items[w.key] = {
      file: rel,
      label: w.label,
      source: `https://bloons.fandom.com/wiki/File:${encodeURIComponent(w.file.replace(/ /g, '_'))}`,
      sourceFile: w.file,
      sha1: w.sha1,
      match,
      original: w.original,
      bytes: webp.length,
      ...(w.mapping ? { mapping: w.mapping } : {}),
    };
  }

  const downloadPage = join(ROOT, 'docs/verification/icon-download.html');
  if (!failed.length) await rm(downloadPage, { force: true });
  if (failed.length) {
    // The wiki's image host serves a Cloudflare challenge to scripts and headless browsers. Offer a
    // page the user can open in a browser and save; `pnpm assets:fetch --from <folder>` matches it.
    const list = failed
      .map(
        (w) =>
          `<figure><img src="${w.url}" alt="" referrerpolicy="no-referrer"><figcaption>${w.label}<br><code>${w.file}</code></figcaption></figure>`,
      )
      .join('');
    const page = `<!doctype html><meta charset="utf-8"><title>Paragon Planner icons</title><style>body{font:14px system-ui;margin:16px}figure{display:inline-block;width:120px;margin:4px;text-align:center;vertical-align:top}img{width:64px;height:64px;object-fit:contain}figcaption{font-size:10px}code{font-size:9px;word-break:break-all}</style><h1>${failed.length} icons to save</h1><p>Open this page in a browser, then use <b>Save page as, Web page complete</b> into an empty folder. Run <code>pnpm assets:fetch --from &lt;that folder&gt;_files</code>, repeating <code>--from</code> for folders saved earlier. Keep the file names the browser gives: it receives WebP copies, which are matched by name and pixel size.</p>${list}`;
    await mkdir(join(ROOT, 'docs/verification'), { recursive: true });
    await writeFile(downloadPage, page);
    console.error(
      `${failed.length} of ${expected.length} icons could not be downloaded or matched. See docs/verification/icon-download.html.`,
    );
  }
  if (!Object.keys(items).length) process.exit(2);
  await mkdir(join(ROOT, 'docs/verification'), { recursive: true });

  const manifest = {
    source: 'Bloons Wiki (bloons.fandom.com)',
    copyright: 'Game artwork (c) Ninja Kiwi. Unofficial fan tool; not endorsed by Ninja Kiwi.',
    fetched: FETCHED,
    matching:
      'sha1 is the wiki original. match "sha1": the vendored file was made from those exact bytes. match "name+size": from the WebP copy the wiki CDN serves browsers, saved under the CDN file name and with the original pixel size.',
    count: Object.keys(items).length,
    expected: expected.length,
    items,
  };
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  // Contact sheet for a one-time visual identity review of what was vendored.
  const cell = (k) =>
    items[k]
      ? `<figure><img src="../../src/assets/icons/${items[k].file}" alt=""><figcaption>${items[k].label}</figcaption></figure>`
      : `<figure class="missing"><figcaption>missing: ${k}</figcaption></figure>`;
  const rows = profile.families
    .map(
      (f) =>
        `<section><h2>${f.tower}</h2><div class="row">${cell(`paragon:${f.id}`)}${cell(`paragon-portrait:${f.id}`)}${cell(`base:${f.id}`)}</div>${[0, 1, 2].map((l) => ['upgrade', 'portrait'].map((k) => `<div class="row">${[1, 2, 3, 4, 5].map((t) => cell(`${k}:${f.id}:${l}-${t}`)).join('')}</div>`).join('')).join('')}</section>`,
    )
    .join('');
  const sheet = `<!doctype html><meta charset="utf-8"><title>Asset contact sheet</title><style>body{font:13px system-ui;margin:16px;background:#f8f7f3}.row{display:flex;gap:6px;margin-bottom:4px}figure{margin:0;width:96px;text-align:center}img{width:48px;height:48px;object-fit:contain}figcaption{font-size:10px}.missing{color:#a32727}</style><h1>Icons fetched ${FETCHED}</h1><div class="row">${cell('totem')}${cell('cash')}${cell('emblem')}</div>${rows}`;
  await writeFile(join(ROOT, 'docs/verification/asset-contact-sheet.html'), sheet);
  const total = Object.values(items).reduce((s, i) => s + i.bytes, 0);
  console.log(`Wrote ${manifest.count} of ${expected.length} icons (${(total / 1024).toFixed(0)} KiB).`);
  if (failed.length) process.exit(2);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
