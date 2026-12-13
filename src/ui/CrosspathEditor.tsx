import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FamilyData } from '../data/profile';
import { formatCash, parseCash, parseCount } from '../domain/money';
import {
  clickTier,
  formatPath,
  isT5,
  LANE_NAMES,
  mainLane,
  ORDINARY_PATHS,
  pathKey,
  type Lane,
  type Path,
} from '../domain/paths';
import { towerCost, upgradeCost, type PriceTable } from '../domain/prices';
import { towerIcon, upgradeIcon } from './assets';
import { GameIcon } from './GameIcon';
import { NumberField } from './NumberField';
import { useValidity } from './context';

export interface EditorValue {
  path: Path;
  count: number;
  paid: number | null;
}

interface Props {
  family: FamilyData;
  table: PriceTable;
  initial: EditorValue;
  mode: 'new' | 'edit';
  onSave: (v: EditorValue) => void;
  onCancel: () => void;
  onRemove?: () => void;
  title?: string;
}

export const upgradeName = (f: FamilyData, p: Path): string => {
  const lane = mainLane(p);
  return lane === null ? f.tower : f.upgrades[lane]![p[lane]! - 1]!.name;
};

/** Three lanes like the in-game upgrade panel. Any tap gives a legal path; changes are announced. */
export function CrosspathEditor({ family, table, initial, mode, onSave, onCancel, onRemove, title }: Props) {
  const [path, setPath] = useState<Path>(initial.path);
  const [count, setCount] = useState(initial.count);
  const [paid, setPaid] = useState<number | null>(initial.paid);
  const [note, setNote] = useState('');
  const grid = useRef<HTMLDivElement>(null);
  const [focusAt, setFocusAt] = useState<[number, number]>([mainLane(initial.path) ?? 0, 0]);

  const each = towerCost(table, path).hi;
  const delta = useMemo(() => {
    if (mode !== 'edit') return null;
    const from = initial.path;
    if (from.every((t, i) => t <= path[i]!)) return upgradeCost(table, from, path).hi;
    return null;
  }, [mode, initial.path, path, table]);

  const best = useMemo(
    () => ORDINARY_PATHS.reduce((a, b) => (towerCost(table, b).hi > towerCost(table, a).hi ? b : a)),
    [table],
  );

  const tap = (lane: Lane, tier: number) => {
    const r = clickTier(path, lane, tier);
    setPath(r.path);
    setNote(
      r.adjustments
        .map((a) => `${LANE_NAMES[a.lane]} ${a.to === 0 ? 'cleared' : `reduced to ${a.to}`}`)
        .join(', '),
    );
  };

  const onKey = (e: React.KeyboardEvent) => {
    const [l, t] = focusAt;
    const moves: Record<string, [number, number]> = {
      ArrowRight: [l, t + 1],
      ArrowLeft: [l, t - 1],
      ArrowDown: [l + 1, t],
      ArrowUp: [l - 1, t],
    };
    const next = moves[e.key];
    if (!next) return;
    e.preventDefault();
    const nl = Math.min(2, Math.max(0, next[0]));
    const nt = Math.min(4, Math.max(0, next[1]));
    setFocusAt([nl, nt]);
    grid.current?.querySelector<HTMLElement>(`[data-cell="${nl}-${nt}"]`)?.focus();
  };

  return (
    <div className="xpath" role="group" aria-label={title ?? (mode === 'new' ? 'New tower' : 'Edit tower')}>
      <div className="xpath__head">
        <div className="row">
          <GameIcon src={towerIcon(family.id, path)} alt="" size={40} fallback={formatPath(path)} />
          <div>
            <div className="xpath__path" aria-live="polite">
              {formatPath(path)}
            </div>
            <div className="muted" style={{ fontSize: 'var(--text-sm)' }}>
              {upgradeName(family, path)}
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="num" style={{ fontWeight: 700 }}>
            {formatCash(each)}
            <span className="muted" style={{ fontWeight: 400 }}>
              {' '}
              each
            </span>
          </div>
          {delta !== null && delta > 0 && (
            <div className="muted num">
              Upgrade from {formatPath(initial.path)}: {formatCash(delta)}
            </div>
          )}
        </div>
      </div>

      <div className="xpath__lanes" ref={grid}>
        {([0, 1, 2] as Lane[]).map((lane) => (
          <div
            key={lane}
            style={{ display: 'contents' }}
            role="group"
            aria-label={`${LANE_NAMES[lane]} path`}
          >
            <span className="xpath__lane-label">{LANE_NAMES[lane]}</span>
            {[1, 2, 3, 4, 5].map((tier) => {
              const u = family.upgrades[lane]![tier - 1]!;
              const bought = path[lane]! >= tier;
              return (
                <button
                  key={tier}
                  type="button"
                  className="tier"
                  data-cell={`${lane}-${tier - 1}`}
                  tabIndex={focusAt[0] === lane && focusAt[1] === tier - 1 ? 0 : -1}
                  aria-pressed={bought}
                  aria-label={`${LANE_NAMES[lane]} tier ${tier}: ${u.name}, ${formatCash(table.upgrades[lane]![tier - 1]!.hi)}`}
                  title={`${u.name} (${formatCash(table.upgrades[lane]![tier - 1]!.hi)})`}
                  onFocus={() => setFocusAt([lane, tier - 1])}
                  onKeyDown={onKey}
                  onClick={() => tap(lane, tier)}
                >
                  <span className="tier__n" aria-hidden="true">
                    {tier}
                  </span>
                  <GameIcon
                    src={upgradeIcon(family.id, lane, tier)}
                    alt=""
                    size={34}
                    fallback={u.name.split(' ')[0]}
                  />
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="xpath__note" aria-live="polite">
        {note}
      </div>

      {mode === 'new' && (
        <div className="row">
          <span className="muted" style={{ fontSize: 'var(--text-sm)' }}>
            Quick pick:
          </span>
          <button type="button" className="btn btn--small" onClick={() => setPath(best)}>
            Most cash per tower: {formatPath(best)}
          </button>
          <button type="button" className="btn btn--small" onClick={() => setPath([0, 0, 0])}>
            Base 0-0-0
          </button>
        </div>
      )}

      <div className="row" style={{ alignItems: 'flex-end' }}>
        {mode === 'new' && (
          <div className="field" style={{ width: 150 }}>
            <span className="field__label" id="new-count">
              How many
            </span>
            <Stepper value={count} onChange={setCount} labelledBy="new-count" />
          </div>
        )}
        <details style={{ flex: 1, minWidth: 200 }} open={paid !== null}>
          <summary>Price actually paid</summary>
          <NumberField
            label="Paid per tower"
            name="editor-paid"
            value={paid}
            onCommit={setPaid}
            parse={parseCash}
            format={formatCash}
            placeholder={`Standard: ${formatCash(each)}`}
            hint="Leave blank to use the standard price. Use this after discounts."
          />
        </details>
      </div>

      {isT5(path) && mode === 'new' && (
        <p className="field__hint">
          T5s beyond one per path count as extra T5s and need an allowance in game settings.
        </p>
      )}

      <div className="row">
        <button type="button" className="btn btn--primary" onClick={() => onSave({ path, count, paid })}>
          {mode === 'new' ? `Add ${count} tower${count > 1 ? 's' : ''}` : 'Save'}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        {onRemove && (
          <button
            type="button"
            className="btn btn--quiet"
            style={{ marginLeft: 'auto', color: 'var(--error)' }}
            onClick={onRemove}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  labelledBy,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  labelledBy?: string;
  label?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft === null ? null : parseCount(draft);
  const invalid = parsed !== null && (parsed.kind !== 'ok' || parsed.value < 1);
  const id = useId();
  const { report } = useValidity();
  useEffect(() => {
    report(id, label ? `${label} count` : 'Count', !invalid);
    return () => report(id, '', true);
  }, [id, invalid, label, report]);
  return (
    <div className="stepper" role="group" aria-labelledby={labelledBy} aria-label={label}>
      <button
        type="button"
        aria-label={`Decrease ${label ?? 'count'}`}
        disabled={value <= 1}
        onClick={() => onChange(Math.max(1, value - 1))}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
      <input
        inputMode="numeric"
        aria-label={label ? `${label} count` : 'Count'}
        value={draft ?? String(value)}
        aria-invalid={invalid || undefined}
        onChange={(e) => {
          setDraft(e.target.value);
          const p = parseCount(e.target.value);
          if (p.kind === 'ok' && p.value >= 1) onChange(p.value);
        }}
        onBlur={() => !invalid && setDraft(null)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setDraft(null);
          if (e.key === 'Enter' && !invalid) setDraft(null);
        }}
      />
      <button
        type="button"
        aria-label={`Increase ${label ?? 'count'}`}
        disabled={value >= 10_000}
        onClick={() => onChange(Math.min(10_000, value + 1))}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
    </div>
  );
}

export const pathEquals = (a: Path, b: Path) => pathKey(a) === pathKey(b);
