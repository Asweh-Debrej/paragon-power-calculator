import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { calm, fill, fresh, ownAllT5s, settled } from './helpers';

const noOverflow = async (page: import('@playwright/test').Page) => {
  const { vw, sw } = await page.evaluate(() => ({
    vw: document.documentElement.clientWidth,
    sw: document.documentElement.scrollWidth,
  }));
  expect(sw, 'horizontal overflow').toBeLessThanOrEqual(vw);
};

test('@layout no horizontal overflow with a long recipe and an open editor', async ({ page }, info) => {
  await fresh(page);
  await page.getByRole('button', { name: /change Paragon/ }).click();
  await page.getByRole('option', { name: /Mega Massive Munitions Factory/ }).click();
  await ownAllT5s(page);
  await page.getByRole('button', { name: 'Add towers' }).click();
  await page.getByRole('button', { name: /^Add 1 tower/ }).click();
  await fill(page, 'Your cash', '3m');
  await settled(page);
  // The cheapest route has the most lines; the choice only exists when it differs from Easy.
  const cheapest = page
    .getByRole('group', { name: 'Route preference' })
    .getByRole('button', { name: 'Cheapest' });
  if (await cheapest.isVisible()) await cheapest.click();
  await settled(page);
  await noOverflow(page);
  await page.getByRole('button', { name: 'Add towers' }).click();
  await noOverflow(page);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-recipe.png`, fullPage: true });
});

test('@layout @mobile accessibility scan of the main states', async ({ page }) => {
  await fresh(page);
  const scan = async () => {
    await calm(page);
    const r = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      r.violations.map(
        (v) =>
          `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} (${n.any[0]?.message ?? ''})`).join('; ')}`,
      ),
    ).toEqual([]);
  };
  await scan();
  await ownAllT5s(page);
  await fill(page, 'Target degree', '20');
  await settled(page);
  await scan();
  await page.getByRole('button', { name: 'Add towers' }).click();
  await scan();
});

test('@mobile-only result is reachable and the sticky bar never covers a focused input', async ({ page }) => {
  await fresh(page);
  await ownAllT5s(page);
  await fill(page, 'Target degree', '20');
  await settled(page);
  const bar = page.locator('.mobile-bar');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(bar).toBeVisible();
  await expect(bar).toContainText('Degree 20');
  await page.getByLabel('Pops', { exact: true }).focus();
  await expect(bar).toBeHidden();
  await page.getByLabel('Pops', { exact: true }).blur();
  // Focusing may have scrolled the result into view (which correctly hides the bar); go back up.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: 'View plan' }).click();
  await expect(page.locator('.headline__degree')).toBeInViewport();
  await page.screenshot({ path: `test-results/screens/mobile-plan.png`, fullPage: true });
});
