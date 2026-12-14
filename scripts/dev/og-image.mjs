// Captures public/og-image.png, the link-preview image, from the real app: 1200x630, light theme,
// a new visitor planning Degree 20. Rerun after visible UI changes, against a production preview:
//   pnpm build && pnpm preview          (in one terminal)
//   node scripts/dev/og-image.mjs http://localhost:4173
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const base = process.argv[2] ?? 'http://localhost:4173';
const out = fileURLToPath(new URL('../../public/og-image.png', import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light' });
await page.goto(base);
await page.evaluate(() => localStorage.clear());
await page.reload();
const target = page.getByRole('textbox', { name: 'Target degree' });
await target.fill('20');
await target.press('Tab');
await page.waitForFunction(
  () =>
    document.querySelector('#plan-result')?.getAttribute('aria-busy') === 'false' &&
    document.querySelector('.headline'),
);
await page.mouse.move(0, 0);
await page.waitForTimeout(400);
await page.screenshot({ path: out });
await browser.close();
console.log(`Wrote ${out}`);
