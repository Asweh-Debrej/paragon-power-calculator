// Derives the favicon and the Apple touch icon from the game's Paragon icon, vendored by
// fetch-icons.mjs as src/assets/icons/site/emblem.webp (see src/data/assets.json for its source).
// Resized only: nothing is drawn. Run after the emblem changes: node scripts/assets/site-icons.mjs
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const path = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const src = path('../../src/assets/icons/site/emblem.webp');
await mkdir(path('../../public/'), { recursive: true });

const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
const png = { compressionLevel: 9, palette: true, quality: 90 };
for (const size of [48, 96]) {
  await sharp(src)
    .resize(size, size, { fit: 'contain', background: transparent })
    .png(png)
    .toFile(path(`../../public/favicon-${size}.png`));
}

// iOS fills transparency with black, so the touch icon sits on the light canvas colour.
const inner = await sharp(src).resize(148, 148, { fit: 'contain', background: transparent }).toBuffer();
await sharp({ create: { width: 180, height: 180, channels: 4, background: '#edf3f8' } })
  .composite([{ input: inner, gravity: 'center' }])
  .png(png)
  .toFile(path('../../public/apple-touch-icon.png'));

console.log('Wrote public/favicon-48.png, public/favicon-96.png and public/apple-touch-icon.png.');
