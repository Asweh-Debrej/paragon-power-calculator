import { expect, test } from '@playwright/test';
import { fill, fresh, ownAllT5s, result, settled } from './helpers';

test('crosspath editor: switch main path in one tap and add towers', async ({ page }) => {
  await fresh(page);
  await page.getByRole('button', { name: 'Add towers' }).click();
  const editor = page.getByRole('group', { name: 'New tower' });
  await editor.getByRole('button', { name: /^Top tier 4/ }).click();
  await editor.getByRole('button', { name: /^Middle tier 2/ }).click();
  await expect(editor.locator('.xpath__path')).toHaveText('4-2-0');
  await editor.getByRole('button', { name: /^Middle tier 3/ }).click();
  await expect(editor.locator('.xpath__path')).toHaveText('2-3-0');
  await expect(editor.locator('.xpath__note')).toHaveText('Top reduced to 2');
  await editor.getByRole('button', { name: 'Increase count' }).click();
  await editor.getByRole('button', { name: 'Add 2 towers' }).click();
  await expect(page.locator('.tower__path')).toHaveText('2-3-0');
  await expect(page.locator('.tower input')).toHaveValue('2');
});

test('A11 number entry: suffixes, paste, incomplete drafts and Escape', async ({ page }) => {
  await fresh(page);
  const budget = page.getByLabel('Cash available now', { exact: true });
  await budget.fill('1.5m');
  await budget.press('Tab');
  await expect(budget).toHaveValue('$1,500,000');
  await budget.fill('250,000');
  await budget.press('Enter');
  await expect(budget).toHaveValue('$250,000');
  await budget.fill('1.');
  await expect(result(page).getByText('Fix Cash available now')).toBeVisible();
  await expect(result(page).locator('.headline')).toHaveCount(0);
  await budget.press('Escape');
  await expect(budget).toHaveValue('$250,000');
  await budget.fill('-2');
  await budget.press('Tab');
  await expect(page.getByText('Must be 0 or more')).toBeVisible();
  await budget.fill('1e309');
  await budget.press('Tab');
  await expect(page.getByText('Use digits, or k / m / b')).toBeVisible();
});

test('A10 blank and zero stay distinct after reload', async ({ page }) => {
  await fresh(page);
  await ownAllT5s(page);
  await fill(page, 'Cash available now', '0');
  await settled(page);
  await expect(result(page).getByText('short', { exact: false })).toBeVisible();
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByLabel('Cash available now', { exact: true })).toHaveValue('$0');
  await expect(page.getByLabel('Target degree', { exact: true })).toHaveValue('');
  await page.getByLabel('Cash available now', { exact: true }).fill('');
  await page.getByLabel('Cash available now', { exact: true }).press('Tab');
  await settled(page);
  await expect(result(page).getByText('Where to start', { exact: false })).toBeVisible();
});

test('A08 apply a plan, then undo restores towers and budget together', async ({ page }) => {
  await fresh(page);
  await ownAllT5s(page);
  await fill(page, 'Cash available now', '300k');
  await fill(page, 'Target degree', '20');
  await page
    .getByRole('group', { name: 'Route preference' })
    .getByRole('button', { name: 'Cheapest' })
    .click();
  await settled(page);
  await page.getByRole('button', { name: 'I placed these' }).click();
  await expect(page.locator('.tower').first()).toBeVisible();
  await expect(page.getByLabel('Cash available now', { exact: true })).not.toHaveValue('$300,000');
  await settled(page);
  // No double spending: the recorded towers are not bought again.
  await expect(result(page).getByRole('button', { name: 'I placed these' })).toHaveCount(0);
  await expect(result(page).getByText('New tower', { exact: false })).toHaveCount(0);
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.tower')).toHaveCount(0);
  await expect(page.getByLabel('Cash available now', { exact: true })).toHaveValue('$300,000');
});

test('A12 switching Paragons keeps each inventory separate', async ({ page }) => {
  await fresh(page);
  await ownAllT5s(page);
  await fill(page, 'Pops', '2m');
  await page.getByRole('button', { name: /change Paragon/ }).click();
  await page.getByRole('option', { name: /Goliath Doomship/ }).click();
  await expect(page.getByRole('button', { name: /Goliath Doomship/ })).toBeFocused();
  await expect(page.getByLabel('Pops', { exact: true })).toHaveValue('');
  await expect(page.getByText('Not buildable yet', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: /change Paragon/ }).click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Pops', { exact: true })).toHaveValue('2,000,000');
});

test('A13 corrupt storage: app opens and offers recovery', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('paragon-planner/v1', '{"schema":1,"workspace":{broken'));
  await page.reload();
  await expect(page.getByText('could not be read', { exact: false })).toBeVisible();
  const backups = await page.evaluate(() =>
    Object.keys(localStorage).filter((k) => k.startsWith('paragon-planner/backup/')),
  );
  expect(backups.length).toBe(1);
});

test('A13 data from a newer version is never overwritten', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem('paragon-planner/v1', JSON.stringify({ schema: 99, workspace: { keep: true } })),
  );
  await page.reload();
  await expect(page.getByText('newer version', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'I own all 3' }).click();
  await page.waitForTimeout(800);
  const raw = await page.evaluate(() => localStorage.getItem('paragon-planner/v1'));
  expect(JSON.parse(raw!).schema).toBe(99);
});

test('A14/A15 unreachable target keeps the target and names the shortfall', async ({ page }) => {
  await fresh(page);
  await ownAllT5s(page);
  await fill(page, 'Cash available now', '200k');
  await fill(page, 'Target degree', '40');
  await settled(page);
  await expect(result(page).getByText(/Degree 40 needs \$[\d,]+\. You are \$[\d,]+ short\./)).toBeVisible();
  await expect(result(page).getByText(/Closest within budget: Degree \d+/)).toBeVisible();
  await expect(page.getByLabel('Target degree', { exact: true })).toHaveValue('40');
});

test('A16 missing artwork falls back to text, never a broken image', async ({ page }) => {
  await page.route(/\.webp$/, (r) => r.abort());
  await fresh(page);
  // Offscreen icons load lazily, so check what is on screen: every visible icon fell back to text.
  await expect(page.locator('img.gicon:visible')).toHaveCount(0);
  await expect(page.locator('.gicon--fallback:visible').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /change Paragon/ })).toBeVisible();
});

test('keyboard only: pick a Paragon, own T5s, set a target', async ({ page }) => {
  await fresh(page);
  await page.keyboard.press('Tab'); // skip link
  await page.keyboard.press('Tab'); // picker
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /Glaive Dominus/ })).toBeFocused();
  await page.getByRole('button', { name: 'I own all 3' }).focus();
  await page.keyboard.press('Enter');
  await page.getByLabel('Target degree', { exact: true }).focus();
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await settled(page);
  await expect(result(page).locator('.headline__degree')).toHaveText('Degree 10');
  await page.locator('body').click({ position: { x: 5, y: 700 } });
  await page.keyboard.press('Control+z');
  await expect(page.getByLabel('Target degree', { exact: true })).toHaveValue('');
});
