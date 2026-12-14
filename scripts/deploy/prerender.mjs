// Puts the build-time prerender into dist/index.html: the first view's markup inside #root, and the
// plan behind it as a JSON block that main.tsx hands to the solver, so hydration matches exactly.
// Runs after `vite build` and `vite build --ssr src/prerender.tsx --outDir dist-ssr` (see package.json).
import { readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const path = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const { render } = await import(pathToFileURL(path('../../dist-ssr/prerender.js')).href);
const { html, plan } = render();

const indexPath = path('../../dist/index.html');
const page = await readFile(indexPath, 'utf8');
const empty = '<div id="root"></div>';
if (!page.includes(empty) || !page.includes('</body>')) throw new Error('dist/index.html has no empty #root');
// `<` is escaped so the JSON can never close its own script element.
const json = JSON.stringify(plan).replace(/</g, '\\u003c');
const out = page
  .replace(empty, () => `<div id="root">${html}</div>`)
  .replace(
    '</body>',
    () => `  <script type="application/json" id="prerendered-plan">${json}</script>\n  </body>`,
  );
await writeFile(indexPath, out);
await rm(path('../../dist-ssr'), { recursive: true, force: true });

const kib = (s) => (Buffer.byteLength(s) / 1024).toFixed(0);
console.log(`dist/index.html prerendered (${kib(html)} KiB markup, ${kib(json)} KiB plan).`);
