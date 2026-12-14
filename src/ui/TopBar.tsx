import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { DIFFICULTIES, type Difficulty } from '../data/profile';
import { formatCash, parseCount } from '../domain/money';
import { difficultyPrice } from '../domain/prices';
import { exportRaw, safeStorage } from '../app/persistence';
import { Btn } from './Btn';
import { useServices, useStoreState, useTheme } from './context';
import { GitHubMark, Glyph } from './glyphs';
import { REPO_URL } from '../app/site';
import { NumberField } from './NumberField';
import { ParagonPicker } from './ParagonPicker';

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  impoppable: 'Impoppable',
  chimps: 'CHIMPS',
};

function usePopover() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return { open, setOpen, box, trigger };
}

function Popover({ label, summary, children }: { label: string; summary: ReactNode; children: ReactNode }) {
  const { open, setOpen, box, trigger } = usePopover();
  const id = useId();
  return (
    <div className="anchor" ref={box}>
      <Btn
        ref={trigger}
        icon="settings"
        className="topbar__settings"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        <span className="sr-only">{label}: </span>
        <span className="settings-summary">{summary}</span>
      </Btn>
      {open && (
        <div id={id} className="popover" role="group" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  );
}

/** A native checkbox drawn as a tactile box; the whole row is the hit target. */
function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="check__text">{children}</span>
    </label>
  );
}

function GameSettings() {
  const { profile, store } = useServices();
  const { workspace } = useStoreState();
  const g = workspace.game;
  const set = (patch: Partial<typeof g>, coalesce?: string) =>
    store.dispatch({ type: 'setGame', patch }, { coalesce });
  const summary = [
    g.coop ? `Co-op ${g.players}P` : 'Solo',
    g.extraT5Allowance ? `+${g.extraT5Allowance} T5` : null,
    g.geraldo ? 'Totems' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const totemPrice = difficultyPrice(profile.totemShop.cost, profile.pricing.difficulties[g.difficulty]).hi;
  return (
    <Popover label="Game settings" summary={summary}>
      <div className="stack">
        <h2 className="popover__title">Game settings</h2>
        <Check checked={g.coop} onChange={(v) => set({ coop: v, players: v ? Math.max(2, g.players) : 1 })}>
          Co-op game
        </Check>
        {g.coop && (
          <div className="field">
            <span className="field__label" id="players-label">
              Players
            </span>
            <div className="seg" role="group" aria-labelledby="players-label">
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={g.players === n}
                  onClick={() => set({ players: n })}
                >
                  {n}
                </button>
              ))}
            </div>
            <span className="field__hint">Cash is pooled; transfers aren’t checked.</span>
          </div>
        )}
        <NumberField
          label="Extra T5s you can place"
          name="extraT5Allowance"
          value={g.extraT5Allowance}
          onCommit={(v) => set({ extraT5Allowance: v ?? 0 }, 'allowance')}
          parse={(s) => parseCount(s, 50)}
          format={String}
          inputMode="numeric"
          stepper={{ min: 0, max: 50, start: () => 0 }}
          hint="From co-op partners, Master Double Cross (Dart, not CHIMPS) or Silas"
        />
        <Check checked={g.geraldo} onChange={(v) => set({ geraldo: v })}>
          Geraldo level {profile.totemShop.levelUnlockedAt}+ (Paragon Power Totems)
        </Check>
        {g.geraldo && (
          <div className="grid-2">
            <NumberField
              label="Totems placed"
              name="placedTotems"
              value={g.placedTotems}
              onCommit={(v) => set({ placedTotems: v ?? 0 }, 'placed')}
              parse={(s) => parseCount(s, 1000)}
              format={String}
              inputMode="numeric"
            />
            <NumberField
              label="Totems you can buy"
              name="totemStock"
              value={g.totemStock}
              onCommit={(v) => set({ totemStock: v ?? 0 }, 'stock')}
              parse={(s) => parseCount(s, 1000)}
              format={String}
              inputMode="numeric"
              hint={`${formatCash(totemPrice)} each. Shop holds ${profile.totemShop.maxQuantity}, +${profile.totemShop.amountToReplenish} a round.`}
            />
          </div>
        )}
      </div>
    </Popover>
  );
}

function ThemeToggle() {
  const { theme } = useServices();
  const { theme: current } = useTheme();
  const dark = current === 'dark';
  return (
    <Btn
      variant="quiet"
      iconOnly
      icon={dark ? 'sun' : 'moon'}
      className="topbar__theme"
      aria-label="Dark theme"
      aria-pressed={dark}
      title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => theme.set(dark ? 'light' : 'dark')}
    />
  );
}

function MoreMenu() {
  const { open, setOpen, box, trigger } = usePopover();
  return (
    <div className="anchor" ref={box}>
      <Btn
        ref={trigger}
        variant="quiet"
        iconOnly
        icon="more"
        aria-label="More actions"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      />
      {open && <MenuItems close={() => setOpen(false)} />}
    </div>
  );
}

/** Mounted only while open, so a half-confirmed reset never survives closing the menu. */
function MenuItems({ close }: { close: () => void }) {
  const { store, theme } = useServices();
  const { canRedo } = useStoreState();
  const { choice, theme: current } = useTheme();
  const [confirm, setConfirm] = useState<'family' | 'all' | null>(null);
  const reset = (kind: 'family' | 'all') => {
    if (confirm !== kind) return setConfirm(kind);
    store.dispatch(
      { type: kind === 'all' ? 'resetAll' : 'resetFamily' },
      { label: kind === 'all' ? 'Everything was reset' : 'This Paragon was cleared' },
    );
    close();
  };
  return (
    <div className="popover popover--menu" role="group" aria-label="More actions">
      <div className="menu">
        <Btn
          variant="quiet"
          icon="redo"
          className="menu-only-narrow"
          disabled={!canRedo}
          onClick={() => store.redo()}
        >
          Redo
        </Btn>
        <Btn
          variant="quiet"
          icon={current === 'dark' ? 'sun' : 'moon'}
          className="menu-only-xs"
          onClick={() => theme.set(current === 'dark' ? 'light' : 'dark')}
        >
          {current === 'dark' ? 'Light theme' : 'Dark theme'}
        </Btn>
        {choice !== 'system' && (
          <Btn variant="quiet" icon={'restore'} onClick={() => theme.set('system')}>
            Match system theme
          </Btn>
        )}
        <Btn variant={confirm === 'family' ? 'danger' : 'quiet'} icon="trash" onClick={() => reset('family')}>
          {confirm === 'family' ? 'Confirm: clear this Paragon' : 'Clear this Paragon'}
        </Btn>
        <Btn variant={confirm === 'all' ? 'danger' : 'quiet'} icon="trash" onClick={() => reset('all')}>
          {confirm === 'all' ? 'Confirm: reset everything' : 'Reset everything'}
        </Btn>
        <Btn variant="quiet" icon="copy" onClick={() => exportRaw(safeStorage())}>
          Download saved data
        </Btn>
        <a
          className="btn btn--quiet menu-only-narrow"
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className="btn__face">
            <GitHubMark size={18} />
            Source on GitHub
            <span className="sr-only"> (opens in a new tab)</span>
          </span>
        </a>
      </div>
    </div>
  );
}

export function TopBar() {
  const { store } = useServices();
  const { workspace, canUndo, canRedo } = useStoreState();
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <h1 className="brand">Paragon Planner</h1>
        <ParagonPicker />
        <div className="topbar__context">
          <div className="select">
            <label className="sr-only" htmlFor="difficulty">
              Difficulty
            </label>
            <select
              id="difficulty"
              value={workspace.game.difficulty}
              onChange={(e) =>
                store.dispatch({ type: 'setGame', patch: { difficulty: e.target.value as Difficulty } })
              }
            >
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {DIFFICULTY_LABEL[d]}
                </option>
              ))}
            </select>
            <Glyph name="chevron" />
          </div>
          <GameSettings />
        </div>
        <div className="topbar__actions">
          <ThemeToggle />
          <Btn
            variant="quiet"
            iconOnly
            icon="undo"
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            disabled={!canUndo}
            onClick={store.undo}
          />
          <Btn
            variant="quiet"
            iconOnly
            icon="redo"
            className="topbar__redo"
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            disabled={!canRedo}
            onClick={store.redo}
          />
          <MoreMenu />
        </div>
        <a
          className="topbar__repo"
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          title="Source on GitHub"
        >
          <GitHubMark />
          <span className="sr-only">Source on GitHub (opens in a new tab)</span>
        </a>
      </div>
    </header>
  );
}

export { DIFFICULTY_LABEL };
