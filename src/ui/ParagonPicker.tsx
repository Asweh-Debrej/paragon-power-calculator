import { useEffect, useId, useRef, useState } from 'react';
import type { FamilyId } from '../data/profile';
import { formatCash } from '../domain/money';
import { priceTable } from '../domain/prices';
import { paragonIcon } from './assets';
import { useServices, useStoreState } from './context';
import { GameIcon } from './GameIcon';
import { Glyph } from './glyphs';

export function ParagonPicker() {
  const { profile, store } = useServices();
  const { workspace } = useStoreState();
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const listId = useId();
  const families = profile.families;
  const active = families.find((f) => f.id === workspace.active)!;
  const price = priceTable(profile, active, workspace.game.difficulty).paragon;

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };
  const choose = (id: FamilyId) => {
    store.dispatch({ type: 'selectFamily', id });
    close();
  };

  const openPanel = () => {
    setFocus(families.findIndex((f) => f.id === workspace.active));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node))
        close(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  useEffect(() => {
    if (open) panel.current?.querySelectorAll<HTMLElement>('[role="option"]')[focus]?.focus();
  }, [open, focus]);

  const onKey = (e: React.KeyboardEvent) => {
    const cols = window.matchMedia('(max-width: 719px)').matches ? 4 : 7;
    const n = families.length;
    const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols } as Record<string, number>;
    if (e.key in move) {
      e.preventDefault();
      setFocus((f) => Math.min(n - 1, Math.max(0, f + move[e.key]!)));
    } else if (e.key === 'Home') setFocus(0);
    else if (e.key === 'End') setFocus(n - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') close(false);
  };

  return (
    <div className="picker">
      <button
        ref={trigger}
        type="button"
        className="picker__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => (open ? close() : openPanel())}
      >
        <GameIcon src={paragonIcon(active.id)} alt="" size={44} fallback="" />
        <span style={{ minWidth: 0 }}>
          <span className="picker__name" style={{ display: 'block' }}>
            {active.paragon}
          </span>
          <span className="picker__meta">
            {active.tower} · <span className="num">{formatCash(price)}</span>
          </span>
        </span>
        <span className="sr-only">, change Paragon</span>
        <span className="picker__caret">
          <Glyph name="chevron" />
        </span>
      </button>
      {open && (
        <div ref={panel} className="picker__panel">
          <div
            id={listId}
            role="listbox"
            aria-label="Choose a Paragon"
            className="picker__grid"
            tabIndex={-1}
            onKeyDown={onKey}
          >
            {families.map((f, i) => (
              <div
                key={f.id}
                role="option"
                tabIndex={i === focus ? 0 : -1}
                aria-selected={f.id === workspace.active}
                className="picker__option"
                onClick={() => choose(f.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    choose(f.id);
                  }
                }}
                onFocus={() => setFocus(i)}
              >
                <GameIcon src={paragonIcon(f.id)} alt="" size={44} fallback="" />
                <span>{f.paragon}</span>
                <span className="picker__option-tower">{f.tower}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
