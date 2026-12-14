// Design review captures across themes, widths and states.
// node scripts/dev/review.mjs <baseUrl> <outDir> <tag> [light|dark] [set: pages|states]
import { chromium } from '@playwright/test';
const [, , base, out, tag = 'x', theme = '', set = 'pages'] = process.argv;
const browser = await chromium.launch();
const errors = [];
async function shot(name, w, h, url, act, { full = true, scheme = 'light', clip } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    colorScheme: scheme,
    hasTouch: w < 500,
  });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${name}: ${e}`));
  await page.goto(`${base}${url}`);
  await page.waitForTimeout(900);
  const target = act ? await act(page) : null;
  await page.waitForTimeout(700);
  if (target) await target.screenshot({ path: `${out}/${tag}-${name}.png` });
  else await page.screenshot({ path: `${out}/${tag}-${name}.png`, fullPage: full, clip });
  await ctx.close();
}
const target = async (p, v) => {
  const t = p.getByRole('textbox', { name: 'Target degree' });
  await t.fill(v);
  await t.press('Tab');
};
for (const s of theme ? [theme] : ['light', 'dark']) {
  const o = (extra = {}) => ({ scheme: s, ...extra });
  if (set === 'pages') {
    await shot(`${s}-desktop-empty`, 1366, 768, '/?scenario=empty', null, o());
    await shot(`${s}-desktop-owned-target`, 1366, 768, '/?scenario=partial', (p) => target(p, '25'), o());
    await shot(`${s}-desktop-budget`, 1440, 900, '/?scenario=long-recipe', null, o());
    await shot(`${s}-phone-empty`, 375, 812, '/?scenario=empty', null, o());
    await shot(`${s}-phone-budget`, 390, 844, '/?scenario=long-recipe', null, o());
  } else {
    await shot(
      `${s}-picker`,
      1366,
      768,
      '/?scenario=owned',
      async (p) => {
        await p.getByRole('button', { name: /change Paragon/ }).click();
      },
      o({ full: false }),
    );
    await shot(
      `${s}-settings`,
      1366,
      768,
      '/?scenario=long-recipe',
      async (p) => {
        await p.getByRole('button', { name: /Game settings/ }).click();
      },
      o({ full: false }),
    );
    await shot(
      `${s}-editor`,
      1366,
      900,
      '/?scenario=partial',
      async (p) => {
        await p.getByRole('button', { name: 'Add towers' }).click();
        await p.getByRole('button', { name: /^Bottom tier 4/ }).click();
        await p.getByRole('button', { name: /^Middle tier 3/ }).click();
        return p.locator('.setup');
      },
      o(),
    );
    await shot(
      `${s}-unreachable`,
      1366,
      900,
      '/?scenario=no-afford',
      async (p) => {
        const b = p.getByRole('textbox', { name: 'Cash available now' });
        await b.fill('300k');
        await b.press('Tab');
        await target(p, '40');
        await p.waitForTimeout(1200);
        return p.locator('.plan');
      },
      o(),
    );
    await shot(
      `${s}-states`,
      1366,
      900,
      '/?scenario=owned',
      async (p) => {
        await target(p, '20');
        await p.waitForTimeout(1200);
        const b = p.getByRole('textbox', { name: 'Cash available now' });
        await b.fill('12x');
        await p.waitForTimeout(1100);
        await p.keyboard.press('Shift+Tab');
        await p.keyboard.press('Tab');
        return p.locator('.plan');
      },
      o(),
    );
    await shot(
      `${s}-limits`,
      1366,
      900,
      '/?scenario=banned',
      async (p) => {
        await p.locator('summary', { hasText: 'Limits' }).click();
        return p.locator('.plan');
      },
      o(),
    );
    await shot(`${s}-zoom200`, 683, 384, '/?scenario=partial', (p) => target(p, '25'), o());
    await shot(
      `${s}-320`,
      320,
      640,
      '/?scenario=partial',
      async (p) => {
        await target(p, '25');
        await p.getByRole('button', { name: /change Paragon/ }).click();
      },
      o({ full: false }),
    );
  }
}
console.log(errors.length ? errors.join('\n') : 'no console errors');
await browser.close();
