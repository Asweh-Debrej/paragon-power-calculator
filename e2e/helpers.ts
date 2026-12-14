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

export async function ownAllT5s(page: Page) {
  await page.getByRole('button', { name: 'I own all 3' }).click();
}

/** Waits for finite CSS animations (entrances, the degree pop) to end, so scans see settled colours. */
export async function calm(page: Page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  );
}
