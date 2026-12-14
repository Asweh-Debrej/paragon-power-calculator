import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STORAGE_KEY } from '../../src/app/persistence';
import { SITE_URL } from '../../src/app/site';

// The static files repeat the site URL literally; keep them in step with src/app/site.ts.
const html = readFileSync('index.html', 'utf8');
const robots = readFileSync('public/robots.txt', 'utf8');
const sitemap = readFileSync('public/sitemap.xml', 'utf8');
const attr = (re: RegExp) => re.exec(html)?.[1];

describe('search metadata', () => {
  it('names the canonical URL everywhere', () => {
    expect(attr(/<link rel="canonical" href="([^"]+)"/)).toBe(SITE_URL);
    expect(attr(/<meta property="og:url" content="([^"]+)"/)).toBe(SITE_URL);
    expect(attr(/<meta property="og:image" content="([^"]+)"/)).toBe(`${SITE_URL}og-image.png`);
    expect(robots).toContain(`Sitemap: ${SITE_URL}sitemap.xml`);
    expect(sitemap).toContain(`<loc>${SITE_URL}</loc>`);
    const ld = JSON.parse(attr(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)!) as {
      '@graph': { url: string }[];
    };
    expect(ld['@graph'].every((n) => n.url === SITE_URL)).toBe(true);
  });

  it('has one title and one description, used consistently', () => {
    const title = attr(/<title>([^<]+)<\/title>/)!;
    expect(title).toContain('Paragon Planner');
    expect(title).toContain('BTD6 Paragon Degree Calculator');
    expect(attr(/<meta property="og:title" content="([^"]+)"/)).toBe(title);
    const description = attr(/<meta\s+name="description"\s+content="([^"]+)"/)!;
    expect(description.length).toBeLessThanOrEqual(160);
    expect(attr(/<meta\s+property="og:description"\s+content="([^"]+)"/)).toBe(description);
  });

  it('pre-paint script hides the prerender only when a saved setup will replace it', () => {
    expect(html).toContain(`localStorage.getItem('${STORAGE_KEY}')`);
  });
});
