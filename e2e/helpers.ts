import { expect, type Page } from '@playwright/test';

export async function fresh(page: Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your setup' })).toBeVisible();
}

export const result = (page: Page) => page.locator('#plan-result');

/** Waits until the plan shows a settled result (not "Updating"). */
export async function settled(page: Page) {
  await expect(result(page)).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 });
}

export async function fill(page: Page, label: string | RegExp, value: string) {
  const input = page.getByLabel(label, { exact: typeof label === 'string' });
  await input.fill(value);
  await input.press('Tab');
}

/** A new Paragon starts with its three T5s built; this only acts if one was marked as not built. */
export async function ownAllT5s(page: Page) {
  const all = page.getByRole('button', { name: 'Mark all built' });
  if (await all.isVisible()) await all.click();
  await expect(page.locator('.t5__toggle[aria-pressed="false"]')).toHaveCount(0);
}

/** Marks every required T5 as not built, so plans include buying them. */
export async function unbuildT5s(page: Page) {
  // The selector is live: each click removes a match, so always take the first.
  const built = page.locator('.t5__toggle[aria-pressed="true"]');
  for (let i = 0; i < 3 && (await built.count()) > 0; i++) await built.first().click();
  await expect(built).toHaveCount(0);
}

/** Waits for finite CSS animations (entrances, the degree pop) to end, so scans see settled colours. */
export async function calm(page: Page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  );
}
