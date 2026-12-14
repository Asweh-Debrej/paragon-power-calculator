import { StrictMode } from 'react';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import '@fontsource-variable/figtree/wght.css';
import '@fontsource-variable/fredoka/wght.css';
import './styles/app.css';
import { PROFILE_RESULT } from './data';
import { createStore } from './app/store';
import { createSaver, load, safeStorage, STORAGE_KEY } from './app/persistence';
import { createSolverClient } from './app/solverClient';
import { createThemeController } from './app/theme';
import type { SolveResult } from './solver/search';
import { AppProvider } from './ui/context';
import { App } from './ui/App';
import { applyDevScenario, prepareDevStorage } from './dev/scenarios';

const container = document.getElementById('root')!;

// iOS Safari only shows :active press feedback once a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

/** The plan computed at build time for the prerendered first view (scripts/deploy/prerender.mjs). */
function prerenderedPlan(): { key: string; result: SolveResult } | null {
  const el = document.getElementById('prerendered-plan');
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as { key: string; result: SolveResult };
  } catch {
    return null;
  }
}

if (!PROFILE_RESULT.ok) {
  // Fail closed: never compute with invalid rules.
  createRoot(container).render(
    <main style={{ padding: 24, maxWidth: 640 }}>
      <h1>Game data failed validation</h1>
      <p>
        Paragon Planner will not show numbers from invalid rules. Reload, or report this with the details
        below.
      </p>
      <pre style={{ whiteSpace: 'pre-wrap' }}>{PROFILE_RESULT.errors.join('\n')}</pre>
    </main>,
  );
} else {
  const profile = PROFILE_RESULT.profile;
  if (import.meta.env.DEV) prepareDevStorage();
  const storage = safeStorage();
  const theme = createThemeController(
    storage,
    typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null,
    (t) => {
      document.documentElement.setAttribute('data-theme', t);
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
        m.setAttribute('content', t === 'dark' ? '#202c38' : '#edf3f8');
        m.removeAttribute('media');
      });
    },
  );
  const hadSaved = storage?.getItem(STORAGE_KEY) != null;
  const loaded = load(storage, profile.id);
  let workspace = loaded.workspace;
  let canSave = loaded.canSave;
  let delayMs: number | undefined;
  let scenario = false;
  if (import.meta.env.DEV) {
    const dev = applyDevScenario(profile, workspace);
    if (dev) {
      workspace = dev.workspace;
      canSave = false;
      delayMs = dev.delayMs;
      scenario = true;
    }
  }
  // Hydrate only what the prerender shows: a new visitor's default first view. A saved setup (or
  // a notice) renders fresh, replacing the prerendered markup, which the pre-paint script keeps
  // hidden until then.
  const plan = prerenderedPlan();
  const hydrate = plan !== null && !hadSaved && loaded.notice === null && !scenario;
  const store = createStore(profile, workspace);
  const solver = createSolverClient({
    createWorker: () => new Worker(new URL('./solver/worker.ts', import.meta.url), { type: 'module' }),
    delayMs,
    initial: hydrate ? plan : undefined,
  });
  let saveFailed = false;
  let root: Root | null = null;
  const render = () => {
    const app = (
      <StrictMode>
        <AppProvider services={{ profile, store, solver, theme }}>
          <App notice={loaded.notice} saveFailed={saveFailed} />
        </AppProvider>
      </StrictMode>
    );
    if (root) root.render(app);
    else if (hydrate) root = hydrateRoot(container, app);
    else (root = createRoot(container)).render(app);
  };
  const saver = createSaver(storage, () => {
    saveFailed = true;
    render();
  });
  if (canSave) store.subscribe(() => saver.save(store.getState().workspace));
  window.addEventListener('pagehide', () => canSave && saver.flush());
  render();
}
