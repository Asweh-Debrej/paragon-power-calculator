// Visual review helper: node scripts/dev/screenshot.mjs <url> <out.png> [width] [height] [full=0|1]
import { chromium } from '@playwright/test';
const [, , url, out, w = '1366', h = '768', full = '0'] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url);
await page.waitForTimeout(1500);
await page.screenshot({ path: out, fullPage: full === '1' });
if (errors.length) console.log('errors:', errors.slice(0, 5));
await browser.close();
