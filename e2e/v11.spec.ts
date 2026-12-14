import { expect, test } from '@playwright/test';
import { calm, fill, fresh, ownAllT5s, result, settled } from './helpers';

const recipe = (page: import('@playwright/test').Page) => page.getByRole('list', { name: 'What to do' });
const cheapest = (page: import('@playwright/test').Page) =>
  page.getByRole('group', { name: 'Route preference' }).getByRole('button', { name: /Cheapest/ });

test.describe('v1.1 interactions', () => {
  test('first use: a starting point sets the target in one tap @smoke', async ({ page }) => {
    await fresh(page);
    await settled(page);
    const first = result(page).getByRole('button', { name: /^Plan Degree 1:/ });
    await expect(first).toBeVisible();
    await first.click();
    await settled(page);
    await expect(page.getByLabel('Target degree', { exact: true })).toHaveValue('1');
    await expect(result(page).locator('.headline__degree')).toHaveText('Degree 1');
    await expect(result(page).locator('.headline__cash-value')).toHaveText('$150,000');
  });

  test('preference cards show both trade-offs and never change the target', async ({ page }) => {
    await fresh(page);
    await ownAllT5s(page);
    await fill(page, 'Target degree', '20');
    await settled(page);
    const prefs = page.getByRole('group', { name: 'Route preference' });
    await expect(prefs.getByRole('button', { name: /Easy/ })).toContainText('$236,877');
    await expect(prefs.getByRole('button', { name: /Cheapest/ })).toContainText('$232,740');
    await cheapest(page).click();
    await settled(page);
    await expect(page.getByLabel('Target degree', { exact: true })).toHaveValue('20');
    await expect(result(page).locator('.headline__cash-value')).toHaveText('$232,740');
  });

  test('balanced: near-cheapest cash with every new sacrifice on one path', async ({ page }) => {
    await fresh(page);
    await fill(page, 'Target degree', '20');
    await settled(page);
    const prefs = page.getByRole('group', { name: 'Route preference' });
    await expect(prefs.getByRole('button')).toHaveCount(3);
    await prefs.getByRole('button', { name: /Balanced/ }).click();
    await settled(page);
    await expect(result(page).locator('.headline__cash-value')).toHaveText('$232,800');
    const place = result(page)
      .locator('.recipe__phase')
      .filter({ has: page.locator('.recipe__label', { hasText: 'Place new towers' }) });
    await expect(place.locator('.step')).toHaveCount(1);
    await expect(prefs.getByRole('button', { name: /Balanced/ })).toHaveAttribute('aria-pressed', 'true');
  });

  test('target stepper starts from the next degree and steps by one', async ({ page }) => {
    await fresh(page);
    await ownAllT5s(page);
    await fill(page, 'Pops', '1.5m'); // Degree 15 now
    await page.getByRole('button', { name: 'Raise target degree' }).click();
    await expect(page.getByLabel('Target degree', { exact: true })).toHaveValue('16');
    await page.getByRole('button', { name: 'Raise target degree' }).click();
    await page.getByRole('button', { name: 'Raise target degree' }).click();
    await page.getByRole('button', { name: 'Lower target degree' }).click();
    await expect(page.getByLabel('Target degree', { exact: true })).toHaveValue('17');
    await settled(page);
    await expect(result(page).locator('.headline__degree')).toHaveText('Degree 17');
  });

  test('T5 tiles start built, toggle one at a time and undo', async ({ page }) => {
    await fresh(page);
    const tile = page.getByRole('button', { name: /^Ultra-Juggernaut:/ });
    await expect(tile).toHaveAttribute('aria-pressed', 'true');
    await tile.click();
    await expect(tile).toHaveAttribute('aria-pressed', 'false');
    await expect(tile).toContainText('Not built');
    await expect(page.locator('.now__eyebrow')).toHaveText('Projected degree');
    await tile.click();
    await expect(tile).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.now__eyebrow')).toHaveText('Degree now');
    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(tile).toHaveAttribute('aria-pressed', 'false');
  });

  test('recipe edit: the slider compensates, nothing is recorded, restore brings the plan back', async ({
    page,
  }) => {
    await fresh(page);
    await ownAllT5s(page);
    await fill(page, 'Target degree', '20');
    await cheapest(page).click();
    await settled(page);
    await recipe(page)
      .getByRole('button', { name: /^Drop .* from the plan$/ })
      .first()
      .click();
    const banner = result(page).locator('.draft');
    await expect(banner).toContainText('Degree 20 kept, slider $0 →');
    await expect(result(page).locator('.headline__degree')).toHaveText('Degree 20');
    await expect(result(page).locator('.headline__cash-value')).not.toHaveText('$232,740');
    // Previews never touch the inventory.
    await expect(page.locator('.tower')).toHaveCount(0);
    await banner.getByRole('button', { name: 'Restore plan' }).click();
    await expect(banner).toHaveCount(0);
    await expect(result(page).locator('.headline__cash-value')).toHaveText('$232,740');
  });

  test('recipe edit past the budget shows the shortfall and blocks recording', async ({ page }) => {
    await fresh(page);
    await ownAllT5s(page);
    await fill(page, 'Your cash', '232,740');
    await fill(page, 'Target degree', '20');
    await settled(page);
    // Only one route fits this cash, so there is no Easy/Cheapest choice to make.
    await expect(page.getByRole('group', { name: 'Route preference' })).toHaveCount(0);
    await expect(result(page).locator('.headline__cash-value')).toHaveText('$232,740');
    await recipe(page)
      .getByRole('button', { name: /^Drop .* from the plan$/ })
      .first()
      .click();
    const banner = result(page).locator('.draft');
    await expect(banner).toContainText(/Reaches Degree \d+, not 20: \$[\d,]+ more cash would keep it/);
    await expect(page.getByRole('button', { name: 'I placed these' })).toBeDisabled();
    await expect(page.getByLabel('Target degree', { exact: true })).toHaveValue('20');
    await banner.getByRole('button', { name: 'Undo edit' }).click();
    await expect(page.getByRole('button', { name: 'I placed these' })).toBeEnabled();
  });

  test('recipe edit can be recorded, and undo removes it in one step', async ({ page }) => {
    await fresh(page);
    await ownAllT5s(page);
    await fill(page, 'Target degree', '20');
    await cheapest(page).click();
    await settled(page);
    const first = recipe(page).locator('.step').first();
    const was = Number(await first.locator('input').inputValue());
    const title = (await first.locator('.step__title').innerText()).split(' ')[0]!;
    await first.getByRole('button', { name: /^Increase/ }).click();
    await expect(result(page).locator('.draft')).toBeVisible();
    await page.getByRole('button', { name: 'I placed these' }).click();
    await expect(page.locator('.tower__path', { hasText: title })).toBeVisible();
    await expect(page.locator('.tower', { hasText: title }).locator('input')).toHaveValue(String(was + 1));
    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('.tower')).toHaveCount(0);
  });

  test('quick total can take its numbers from the tower list without losing it', async ({ page }) => {
    await fresh(page);
    await ownAllT5s(page);
    await page.getByRole('button', { name: 'Add towers' }).click();
    await page.getByRole('button', { name: /^Add 1 tower/ }).click();
    await page
      .getByRole('group', { name: 'How to enter sacrifices' })
      .getByRole('button', { name: 'Quick total' })
      .click();
    await page.getByRole('button', { name: 'Use these totals' }).click();
    await expect(page.getByLabel('Paid for other towers', { exact: true })).not.toHaveValue('');
    await page
      .getByRole('group', { name: 'How to enter sacrifices' })
      .getByRole('button', { name: 'Tower list' })
      .click();
    await expect(page.locator('.tower')).toHaveCount(1);
  });

  test('theme: explicit choice persists, paints before the app loads, keeps the workspace', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await fresh(page);
    await fill(page, 'Pops', '2m');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.waitForTimeout(600);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByLabel('Pops', { exact: true })).toHaveValue('2,000,000');
    // The pre-paint script alone sets the theme: block the bundle and check again.
    await page.route(/\.js$/, (r) => r.abort());
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.unroute(/\.js$/);
    await page.reload();
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('button', { name: 'Match system theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('system dark is followed until a choice is made', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await fresh(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('pressed buttons keep their hit area still', async ({ page }) => {
    await fresh(page);
    const btn = page.getByRole('button', { name: 'Raise target degree' });
    const before = await btn.boundingBox();
    const box = before!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(80);
    const during = await btn.boundingBox();
    const face = await btn.locator('.btn__face').evaluate((el) => getComputedStyle(el).transform);
    await page.mouse.up();
    expect(during).toEqual(before);
    expect(face).not.toBe('none');
  });
});

test('@layout @mobile accessibility scan in the dark theme', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  await page.emulateMedia({ colorScheme: 'dark' });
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
  await page
    .getByRole('group', { name: 'Route preference' })
    .getByRole('button', { name: /Cheapest/ })
    .click();
  await settled(page);
  await scan();
  await page.getByRole('list', { name: 'What to do' }).getByRole('button', { name: /^Drop/ }).first().click();
  await scan();
});
