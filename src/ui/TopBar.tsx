import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { DIFFICULTIES, type Difficulty } from '../data/profile';
import { formatCash, parseCount } from '../domain/money';
import { difficultyPrice } from '../domain/prices';
import { exportRaw, safeStorage } from '../app/persistence';
import { useServices, useStoreState } from './context';
import { Glyph } from './glyphs';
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
      <button
        ref={trigger}
        type="button"
        className="btn"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        <Glyph name="settings" />
        <span className="sr-only">{label}: </span>
        <span className="settings-summary">{summary}</span>
      </button>
      {open && (
        <div id={id} className="popover" role="group" aria-label={label}>
          {children}
        </div>
      )}
    </div>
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
        <label className="row">
          <input
            type="checkbox"
            checked={g.coop}
            onChange={(e) =>
              set({ coop: e.target.checked, players: e.target.checked ? Math.max(2, g.players) : 1 })
            }
          />
          Co-op game
        </label>
        {g.coop && (
          <div className="field">
            <label className="field__label" htmlFor="players">
              Players
            </label>
            <select
              id="players"
              className="field__input"
              value={g.players}
              onChange={(e) => set({ players: Number(e.target.value) })}
            >
              {[2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span className="field__hint">
              Budget is treated as pooled cash. Transfers between players are assumed, not checked.
            </span>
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
          hint="Beyond one per path: co-op partners' T5s, Master Double Cross (Dart, not in CHIMPS) or Silas. Each adds 6,000 power."
        />
        <label className="row">
          <input type="checkbox" checked={g.geraldo} onChange={(e) => set({ geraldo: e.target.checked })} />
          Geraldo level {profile.totemShop.levelUnlockedAt}+ (Paragon Power Totems)
        </label>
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
              hint={`${formatCash(totemPrice)} each. Shop holds up to ${profile.totemShop.maxQuantity}, +${profile.totemShop.amountToReplenish} per round.`}
            />
          </div>
        )}
      </div>
    </Popover>
  );
}

function MoreMenu() {
  const { open, setOpen, box, trigger } = usePopover();
  return (
    <div className="anchor" ref={box}>
      <button
        ref={trigger}
        type="button"
        className="icon-btn"
        aria-label="More actions"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Glyph name="more" />
      </button>
      {open && <MenuItems close={() => setOpen(false)} />}
    </div>
  );
}

/** Mounted only while open, so a half-confirmed reset never survives closing the menu. */
function MenuItems({ close }: { close: () => void }) {
  const { store } = useServices();
  const { canRedo } = useStoreState();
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
    <div className="popover" role="group" aria-label="More actions" style={{ width: 260 }}>
      <div className="stack" style={{ gap: 'var(--space-2)' }}>
        <button
          type="button"
          className="btn menu-only-narrow"
          disabled={!canRedo}
          onClick={() => store.redo()}
        >
          <Glyph name="redo" /> Redo
        </button>
        <button type="button" className="btn" onClick={() => reset('family')}>
          {confirm === 'family' ? 'Confirm: clear this Paragon' : 'Clear this Paragon'}
        </button>
        <button type="button" className="btn" onClick={() => reset('all')}>
          {confirm === 'all' ? 'Confirm: reset everything' : 'Reset everything'}
        </button>
        <button type="button" className="btn btn--quiet" onClick={() => exportRaw(safeStorage())}>
          Download saved data
        </button>
        <span className="field__hint">Clearing can be undone.</span>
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
        <ParagonPicker />
        <div className="topbar__context">
          <label className="sr-only" htmlFor="difficulty">
            Difficulty
          </label>
          <select
            id="difficulty"
            className="field__input"
            style={{ width: 'auto' }}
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
          <GameSettings />
        </div>
        <div className="topbar__actions">
          <button
            type="button"
            className="icon-btn"
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            disabled={!canUndo}
            onClick={store.undo}
          >
            <Glyph name="undo" />
          </button>
          <button
            type="button"
            className="icon-btn topbar__redo"
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            disabled={!canRedo}
            onClick={store.redo}
          >
            <Glyph name="redo" />
          </button>
          <MoreMenu />
        </div>
      </div>
    </header>
  );
}

export { DIFFICULTY_LABEL };
