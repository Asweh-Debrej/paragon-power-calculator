import { expect, test, type Page } from '@playwright/test';
import { fill, result, settled } from './helpers';

/** Console errors and uncaught exceptions, which include React's hydration mismatch reports. */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

test('the first view is in the HTML itself, without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Paragon Planner' })).toBeAttached();
  await expect(page.getByRole('heading', { name: 'Setup', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Plan', exact: true })).toBeVisible();
  await expect(page.getByText('Where to start')).toBeVisible();
  await expect(page.getByText('Apex Plasma Master').first()).toBeVisible();
  await expect(page.locator('footer')).toContainText('Unofficial fan tool');
  await context.close();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`@deploy a new visitor's first view hydrates cleanly (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const errors = collectErrors(page);
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    // The prerendered plan is reused: the starting points are there without waiting for the worker.
    await expect(result(page).getByText('Where to start')).toBeVisible();
    await expect(result(page)).toHaveAttribute('aria-busy', 'false');
    // Interactive after hydration, with the worker.
    await fill(page, 'Target degree', '20');
    await settled(page);
    await expect(result(page).locator('.headline__degree')).toHaveText('Degree 20');
    // The theme control caught up with the visitor's theme after hydration.
    await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
    expect(errors).toEqual([]);
  });
}

test('a returning visitor gets their saved setup, never the prerendered default', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await fill(page, 'Target degree', '25');
  await settled(page);
  await page.waitForTimeout(700); // let the debounced save land
  const errors = collectErrors(page);
  // Record whether the prerendered default was ever visible before the saved setup replaced it.
  await page.addInitScript(() => {
    const w = window as unknown as { shownDefault: boolean };
    w.shownDefault = false;
    const check = () => {
      const root = document.getElementById('root');
      if (!root?.firstChild) return;
      const hidden = document.documentElement.hasAttribute('data-restoring');
      if (!hidden && root.querySelector('.explore__lead, .suggest')) w.shownDefault = true;
    };
    new MutationObserver(check).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await page.reload();
  await expect(page.getByLabel('Target degree', { exact: true })).toHaveValue('25');
  await settled(page);
  await expect(result(page).locator('.headline__degree')).toHaveText('Degree 25');
  await expect(page.locator('html')).not.toHaveAttribute('data-restoring');
  expect(await page.evaluate(() => (window as unknown as { shownDefault: boolean }).shownDefault)).toBe(
    false,
  );
  expect(errors).toEqual([]);
});
