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

3. Save and deploy. The site is served at `https://paragon-planner.<your-subdomain>.workers.dev`.

From then on every push to `master` tests, builds and deploys. To get a preview URL for other branches, enable builds for non-production branches in the Worker's build settings.

### What a build does

- Node comes from `.nvmrc` (26) and pnpm from `packageManager` in `package.json`; Cloudflare installs dependencies itself.
- `pnpm build:cloudflare` runs the unit, solver and data tests, then `pnpm build` (typecheck, Vite, then `scripts/deploy/headers.mjs`). A failing test stops the deploy. Lint, formatting and browser tests run in GitHub CI.

### Headers (`dist/_headers`, generated)

- `/assets/*` is cached for a year as immutable: its file names change with their content.
- `index.html` keeps Cloudflare's default (revalidate on every visit), so a new deploy is picked up on the next load.
- A Content-Security-Policy allows only this origin, plus the inline pre-paint theme script by its hash, computed from the `index.html` being deployed. Zod runs without its `eval`-based JIT for the same reason (`src/data/profile.ts`).
- `e2e/deploy.spec.ts` replays these exact headers in Chromium and iPhone WebKit and fails on any policy violation.

Unknown paths return 404. There is deliberately no single-page fallback: the app has one URL, and its asset paths are relative.

### Worth knowing

- Saved data belongs to the site's origin. Moving to another domain starts empty; use **Download saved data** in the menu first.
- Node 26 is installed from `.nvmrc` because the build image preinstalls only 22 and 24. If that ever fails, set the build variable `NODE_VERSION=24` (the project supports Node 24 and up).
- A custom domain on Workers needs the domain to be managed by Cloudflare.
- Manual deploy, without Git: `pnpm build && npx wrangler deploy` after `npx wrangler login`.

## Any other static host

`dist/` uses relative asset paths, so it works from any folder of any static host. Without Cloudflare (or another host that reads `_headers`) the caching and security headers are simply not applied.
