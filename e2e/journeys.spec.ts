import { expect, test } from '@playwright/test';
import { fill, fresh, ownAllT5s, result, settled, unbuildT5s } from './helpers';

test.describe('three journeys @smoke', () => {
  test('check a setup: towers, pops and slider give a degree', async ({ page }) => {
    await fresh(page);
    await ownAllT5s(page);
    await fill(page, 'Pops', '1.5m');
    // 1,500,000 / 180 = 8,333 power -> Degree 15
    await expect(page.locator('.now__degree')).toHaveText('Degree 15');
    await page.getByText('More inputs').click();
    await fill(page, 'Cash slider', '86,877');
    // 8,333 damage power + 11,032 cash power = 19,365 -> Degree 29
    await expect(page.locator('.now__degree')).toHaveText('Degree 29');
  });

  test('plan from a budget: best degree and a recipe', async ({ page }) => {
    await fresh(page);
    await ownAllT5s(page);
    await fill(page, 'Your cash', '450k');
    await settled(page);
    await expect(result(page).locator('.headline__degree')).toContainText('Degree');
    await expect(result(page).getByText('Best you can afford')).toBeVisible();
    await expect(result(page).getByText('Cash slider')).toBeVisible();
    await expect(result(page).locator('.headline__cash-value')).toBeVisible();
  });

  test('reach a target: easy vs cheapest keeps the target', async ({ page }) => {
    await fresh(page);
    await ownAllT5s(page);
    await fill(page, 'Target degree', '20');
    await settled(page);
    await expect(result(page).locator('.headline__degree')).toHaveText('Degree 20');
    await expect(result(page).locator('.headline__cash-value')).toHaveText('$236,877');
    await page
      .getByRole('group', { name: 'Route preference' })
      .getByRole('button', { name: 'Cheapest' })
      .click();
    await settled(page);
    await expect(result(page).locator('.headline__degree')).toHaveText('Degree 20');
    await expect(result(page).locator('.headline__cash-value')).toHaveText('$232,740');
    await expect(page.getByLabel('Target degree', { exact: true })).toHaveValue('20');
  });

  test('A01 T5s marked as not built are bought in the plan and counted in its cost', async ({ page }) => {
    await fresh(page);
    // Built by default: Degree 1 is the Paragon alone.
    await fill(page, 'Target degree', '1');
    await settled(page);
    await expect(result(page).locator('.headline__cash-value')).toHaveText('$150,000');
    await unbuildT5s(page);
    await settled(page);
    await expect(result(page).locator('.headline__cash-value')).toHaveText('$245,415');
    await expect(result(page).getByText('Required T5', { exact: false })).toHaveCount(3);
  });
});
