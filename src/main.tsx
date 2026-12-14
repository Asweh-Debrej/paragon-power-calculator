import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/figtree/wght.css';
import '@fontsource-variable/fredoka/wght.css';
import './styles/app.css';
import { PROFILE_RESULT } from './data';
import { createStore } from './app/store';
import { createSaver, load, safeStorage } from './app/persistence';
import { createSolverClient } from './app/solverClient';
import { createThemeController } from './app/theme';
import { AppProvider } from './ui/context';
import { App } from './ui/App';
import { applyDevScenario, prepareDevStorage } from './dev/scenarios';

const root = createRoot(document.getElementById('root')!);

// iOS Safari only shows :active press feedback once a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

if (!PROFILE_RESULT.ok) {
  // Fail closed: never compute with invalid rules.
  root.render(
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
  const loaded = load(storage, profile.id);
  let workspace = loaded.workspace;
  let canSave = loaded.canSave;
  let delayMs: number | undefined;
  if (import.meta.env.DEV) {
    const dev = applyDevScenario(profile, workspace);
    if (dev) {
      workspace = dev.workspace;
      canSave = false;
      delayMs = dev.delayMs;
    }
  }
  const store = createStore(profile, workspace);
  const solver = createSolverClient({
    createWorker: () => new Worker(new URL('./solver/worker.ts', import.meta.url), { type: 'module' }),
    delayMs,
  });
  let saveFailed = false;
  const render = () =>
    root.render(
      <StrictMode>
        <AppProvider services={{ profile, store, solver, theme }}>
          <App notice={loaded.notice} saveFailed={saveFailed} />
        </AppProvider>
      </StrictMode>,
    );
  const saver = createSaver(storage, () => {
    saveFailed = true;
    render();
  });
  if (canSave) store.subscribe(() => saver.save(store.getState().workspace));
  window.addEventListener('pagehide', () => canSave && saver.flush());
  render();
}
