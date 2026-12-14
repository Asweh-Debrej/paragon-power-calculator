import { readFileSync } from 'node:fs';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { fill, result, settled } from './helpers';

/**
 * Replays dist/_headers (what Cloudflare will send) on every response, including the solver
 * worker's script, so a policy that blocks the pre-paint script, the worker, storage or styling
 * fails here rather than in production. `vite preview` itself sends none of these headers.
 */
type Rule = { pattern: RegExp; headers: Record<string, string> };

function parseHeaders(text: string): Rule[] {
  const rules: Rule[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      const glob = line
        .trim()
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*');
      rules.push({ pattern: new RegExp(`^${glob}$`), headers: {} });
    } else {
      const at = line.indexOf(':');
      rules.at(-1)!.headers[line.slice(0, at).trim().toLowerCase()] = line.slice(at + 1).trim();
    }
  }
  return rules;
}

const rules = parseHeaders(readFileSync('dist/_headers', 'utf8'));
const headersFor = (path: string) =>
  Object.assign({}, ...rules.filter((r) => r.pattern.test(path)).map((r) => r.headers)) as Record<
    string,
    string
  >;

async function withDeployHeaders(context: BrowserContext, page: Page): Promise<string[]> {
  await context.route('**/*', async (route) => {
    const response = await route.fetch();
    const path = new URL(route.request().url()).pathname;
    await route.fulfill({ response, headers: { ...response.headers(), ...headersFor(path) } });
  });
  const violations: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) =>
      console.error(`Refused to load: ${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  return violations;
}

test('@deploy headers: the app works under the production Content-Security-Policy', async ({
  context,
  page,
}) => {
  const violations = await withDeployHeaders(context, page);
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  // Inline pre-paint script (allowed by hash) and the module bundle.
  await expect(page.locator('html')).toHaveAttribute('data-theme', /^(light|dark)$/);
  // The solver Web Worker.
  await fill(page, 'Target degree', '20');
  await settled(page);
  await expect(result(page).locator('.headline__degree')).toHaveText('Degree 20');
  // Game art and fonts.
  await expect(page.locator('img.gicon').first()).toHaveJSProperty('complete', true);
  expect(await page.evaluate(() => document.fonts.check('600 16px "Fredoka Variable"'))).toBe(true);
  // Local persistence survives a reload.
  // Below 400px the theme toggle lives in the "More actions" menu.
  if (!(await page.getByRole('button', { name: 'Dark theme' }).isVisible()))
    await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.getByLabel('Target degree', { exact: true })).toHaveValue('20');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  // With the bundle blocked, the hashed inline script alone still sets the theme.
  await page.route(/\/assets\/.*\.js$/, (r) => r.abort());
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  expect(violations).toEqual([]);
});

test('@deploy headers: fingerprinted assets are immutable, the page is revalidated', () => {
  expect(headersFor('/assets/index-abc123.js')['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(headersFor('/')['cache-control']).toBeUndefined();
  expect(headersFor('/')['content-security-policy']).toMatch(/script-src 'self' 'sha256-[A-Za-z0-9+/]+=*'/);
});
