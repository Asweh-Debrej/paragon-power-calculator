/**
 * Build-time prerender of the first view a new visitor gets (default workspace, light theme), so
 * the page has real content before any script runs: for crawlers, link previews and a faster first
 * paint. scripts/deploy/prerender.mjs puts the markup and the plan into dist/index.html, and
 * main.tsx hydrates it when the visitor has nothing saved. It must render exactly what main.tsx
 * renders for that state.
 */
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { requireProfile } from './data';
import { derive } from './app/request';
import { defaultWorkspace } from './app/schema';
import { createSolverClient } from './app/solverClient';
import { createStore } from './app/store';
import { createThemeController } from './app/theme';
import { solve } from './solver/search';
import { App } from './ui/App';
import { AppProvider } from './ui/context';

export function render(): { html: string; plan: { key: string; result: ReturnType<typeof solve> } } {
  const profile = requireProfile();
  const workspace = defaultWorkspace(profile.id);
  const { key, request } = derive(profile, workspace);
  if (!key || !request) throw new Error('The default workspace has no plan request');
  const plan = { key, result: solve(profile, request) };
  const solver = createSolverClient({
    createWorker: () => {
      throw new Error('No worker during prerender');
    },
    initial: plan,
  });
  // No storage and no media query: the controller resolves to PRERENDER_THEME (system, light).
  const theme = createThemeController(null, null, () => {});
  const html = renderToString(
    <StrictMode>
      <AppProvider services={{ profile, store: createStore(profile, workspace), solver, theme }}>
        <App notice={null} saveFailed={false} />
      </AppProvider>
    </StrictMode>,
  );
  return { html, plan };
}
