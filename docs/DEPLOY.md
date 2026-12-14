# Deploying

Paragon Planner is a static site. `pnpm build` writes everything to `dist/`: the page, scripts, styles, fonts, icons, the solver's Web Worker and `_headers`. No server code runs, nothing is fetched at runtime, and saved data stays in the browser's `localStorage`.

## Cloudflare (Workers static assets, free plan)

`wrangler.jsonc` describes a Worker with static assets only: Cloudflare serves `dist/` and runs no script. Workers static assets is Cloudflare's recommended home for new static sites (Pages still works, but gets no new features).

### One-time setup

1. In the Cloudflare dashboard: **Workers & Pages**, **Create**, **Import a repository**, then pick this GitHub repository.
2. Use these settings:

   | Setting           | Value                                                     |
   | ----------------- | --------------------------------------------------------- |
   | Name              | `paragon-planner` (must equal `name` in `wrangler.jsonc`) |
   | Production branch | `master`                                                  |
   | Build command     | `pnpm build:cloudflare`                                   |
   | Deploy command    | `npx wrangler deploy` (the default)                       |
   | Root directory    | empty                                                     |
   | Build variables   | none                                                      |

3. Save and deploy.

The site is served only on its custom domain, `https://paragon-planner.asweh.com/`, declared in `wrangler.jsonc` (`routes`, `custom_domain`). The `workers.dev` route is turned off (`workers_dev: false`) so search engines never index a duplicate. To serve another domain, change `routes`, `SITE_URL` in `src/app/site.ts` and the URLs in `index.html`, `public/robots.txt` and `public/sitemap.xml` (`tests/unit/seo.test.ts` checks they agree).

From then on every push to `master` tests, builds and deploys. To get a preview URL for other branches, enable builds for non-production branches in the Worker's build settings; preview hostnames are sent `X-Robots-Tag: noindex`.

### What a build does

- Node comes from `.nvmrc` (26) and pnpm from `packageManager` in `package.json`; Cloudflare installs dependencies itself.
- `pnpm build:cloudflare` runs the unit, solver and data tests, then `pnpm build`: typecheck, the Vite client build, a server-side build of `src/prerender.tsx`, `scripts/deploy/prerender.mjs`, then `scripts/deploy/headers.mjs`. A failing test stops the deploy. Lint, formatting and browser tests run in GitHub CI.

### Prerendered first view

`dist/index.html` carries the real first view a new visitor gets (default setup, light theme), rendered at build time, plus the plan behind it as a JSON block. Crawlers and link previews see the actual page, and it paints before any script runs. `main.tsx` hydrates it when the visitor has nothing saved, reusing that plan instead of waiting for the solver. A returning visitor's saved setup renders fresh and replaces it; the pre-paint script keeps the default hidden until then, so it never flashes. `e2e/prerender.spec.ts` checks the content without JavaScript, clean hydration in both themes, and the returning visitor.

### Headers (`dist/_headers`, generated)

- `/assets/*` is cached for a year as immutable: its file names change with their content.
- `index.html` keeps Cloudflare's default (revalidate on every visit), so a new deploy is picked up on the next load.
- A Content-Security-Policy allows only this origin, plus the inline pre-paint theme script by its hash, computed from the `index.html` being deployed. The JSON-LD and the prerendered plan are data blocks, not scripts. Zod runs without its `eval`-based JIT for the same reason (`src/data/profile.ts`).
- Any `*.workers.dev` hostname (including Version preview URLs) is sent `X-Robots-Tag: noindex`.
- Cloudflare Web Analytics is enabled for the site, so Cloudflare injects its cookieless beacon into pages served to browsers. The policy allows exactly that script (`static.cloudflareinsights.com`) and its reports (`cloudflareinsights.com`); it is the only third-party request. Turning Web Analytics off in the dashboard removes it; the policy entries are then unused.
- `e2e/deploy.spec.ts` replays these exact headers in Chromium and iPhone WebKit and fails on any policy violation.

Unknown paths return 404. There is deliberately no single-page fallback: the app has one URL, and its asset paths are relative.

### Worth knowing

- Saved data belongs to the site's origin. Moving to another domain starts empty; use **Download saved data** in the menu first.
- Node 26 is installed from `.nvmrc` because the build image preinstalls only 22 and 24. If that ever fails, set the build variable `NODE_VERSION=24` (the project supports Node 24 and up).
- A custom domain on Workers needs the domain to be managed by Cloudflare.
- Manual deploy, without Git: `pnpm build && npx wrangler deploy` after `npx wrangler login`.

## Search and sharing

What the site gives crawlers and link previews:

- **Title and description**: "Paragon Planner: BTD6 Paragon Degree Calculator", and one description shared by the meta, Open Graph and JSON-LD tags (`index.html`).
- **Canonical URL**: `https://paragon-planner.asweh.com/`, so query strings and deployment hostnames fold into it.
- **Structured data**: `WebSite` (the site name Google shows) and `WebApplication`.
- **`robots.txt` and `sitemap.xml`** in `public/`. The site's own `robots.txt` is what is served (before it existed, the zone served only Cloudflare's managed content-signals preamble, with no rules).
- **Favicons**: `public/favicon-48.png`, `favicon-96.png` and `apple-touch-icon.png`, resized from the game's Paragon icon (vendored by the icon pipeline, see `src/data/assets.json`) by `node scripts/assets/site-icons.mjs`.
- **Social image**: `public/og-image.png`, a 1200x630 capture of the real app. After visible UI changes, run `pnpm build && pnpm preview`, then `node scripts/dev/og-image.mjs http://localhost:4173`.

### Google Search Console

1. Open [Google Search Console](https://search.google.com/search-console) and **Add property**. Choose **Domain** and enter `asweh.com`; it covers the subdomain and needs no code change.
2. Verify with the DNS TXT record Google shows: in the Cloudflare dashboard, open the `asweh.com` zone, **DNS**, **Add record**, type `TXT`, name `@`, and paste the `google-site-verification=...` value. Then press **Verify** (DNS can take a few minutes).
3. In the new property, open **Sitemaps** and submit `https://paragon-planner.asweh.com/sitemap.xml`.
4. Open **URL Inspection**, enter `https://paragon-planner.asweh.com/`, choose **Test live URL**, and check the rendered page and screenshot. Then **Request indexing**.
5. Over the following days, **Pages** (under Indexing) shows whether the page is indexed, and which URL Google chose as canonical.

Bing Webmaster Tools can import the verified property and sitemap from Search Console.

## Any other static host

`dist/` uses relative asset paths, so it works from any folder of any static host. Without Cloudflare (or another host that reads `_headers`) the caching and security headers are simply not applied.
