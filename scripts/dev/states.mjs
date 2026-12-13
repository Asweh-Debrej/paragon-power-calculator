// Captures key UI states for design review: node scripts/dev/states.mjs <baseUrl> <outDir>
import { chromium } from '@playwright/test';
const [, , base, out] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
await page.goto(`${base}/?scenario=partial`);
await page.waitForTimeout(800);
await page.getByRole('textbox', { name: 'Target degree' }).fill('25');
await page.getByRole('textbox', { name: 'Target degree' }).press('Tab');
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/route.png` });
await page.getByRole('button', { name: 'Add towers' }).click();
await page.getByRole('button', { name: /^Bottom tier 4/ }).click();
await page.getByRole('button', { name: /^Middle tier 2/ }).click();
await page.screenshot({ path: `${out}/editor.png`, fullPage: true });
await page.getByRole('button', { name: 'Cancel' }).click();
await page.getByRole('button', { name: /change Paragon/ }).click();
await page.screenshot({ path: `${out}/picker.png` });
await browser.close();
