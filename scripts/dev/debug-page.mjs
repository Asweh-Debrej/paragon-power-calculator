// Prints console, page and worker errors for a URL: node scripts/dev/debug-page.mjs <url> [waitMs]
import { chromium } from '@playwright/test';
const [, , url, wait = '4000'] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('console', (m) => console.log(`[console.${m.type()}]`, m.text()));
page.on('pageerror', (e) => console.log('[pageerror]', String(e)));
page.on('worker', (w) => {
  console.log('[worker started]', w.url());
  w.on('close', () => console.log('[worker closed]'));
});
page.on('requestfailed', (r) => console.log('[requestfailed]', r.url(), r.failure()?.errorText));
await page.goto(url);
await page.waitForTimeout(+wait);
console.log('[result text]', (await page.locator('#plan-result').innerText()).slice(0, 300));
await browser.close();
