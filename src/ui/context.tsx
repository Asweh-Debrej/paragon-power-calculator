import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { Profile } from '../data/profile';
import type { Store } from '../app/store';
import type { SolverClient } from '../app/solverClient';
import { PRERENDER_THEME, type ThemeController } from '../app/theme';

interface AppServices {
  profile: Profile;
  store: Store;
  solver: SolverClient;
  theme: ThemeController;
}

const Services = createContext<AppServices | null>(null);

interface Validity {
  invalid: ReadonlyMap<string, string>;
  report(id: string, label: string, ok: boolean): void;
}
const ValidityCtx = createContext<Validity | null>(null);

export function AppProvider({ services, children }: { services: AppServices; children: ReactNode }) {
  const [invalid, setInvalid] = useState<ReadonlyMap<string, string>>(new Map());
  const report = useCallback((id: string, label: string, ok: boolean) => {
    setInvalid((prev) => {
      if (ok ? !prev.has(id) : prev.get(id) === label) return prev;
      const next = new Map(prev);
      if (ok) next.delete(id);
      else next.set(id, label);
      return next;
    });
  }, []);
  const validity = useMemo(() => ({ invalid, report }), [invalid, report]);
  return (
    <Services.Provider value={services}>
      <ValidityCtx.Provider value={validity}>{children}</ValidityCtx.Provider>
    </Services.Provider>
  );
}

export function useServices(): AppServices {
  const s = useContext(Services);
  if (!s) throw new Error('AppProvider missing');
  return s;
}

export function useStoreState() {
  const { store } = useServices();
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

export function useSolverState() {
  const { solver } = useServices();
  return useSyncExternalStore(solver.subscribe, solver.getState, solver.getState);
}

export function useTheme() {
  const { theme } = useServices();
  return useSyncExternalStore(theme.subscribe, theme.getState, () => PRERENDER_THEME);
}

export function useValidity(): Validity {
  const v = useContext(ValidityCtx);
  if (!v) throw new Error('AppProvider missing');
  return v;
}
