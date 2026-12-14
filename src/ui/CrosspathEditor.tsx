import { useMemo, useRef, useState } from 'react';
import type { FamilyData } from '../data/profile';
import { formatCash, parseCash } from '../domain/money';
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
import { Btn } from './Btn';
import { GameIcon } from './GameIcon';
import { NumberField } from './NumberField';
import { Stepper } from './Stepper';

export interface EditorValue {
  path: Path;
  count: number;
  paid: number | null;
}

export const upgradeName = (f: FamilyData, p: Path): string => {
  const lane = mainLane(p);
  return lane === null ? f.tower : f.upgrades[lane]![p[lane]! - 1]!.name;
};

/** Upgrade pips like the in-game panel: five per path, filled up to the bought tier. Decorative. */
export function Pips({ path }: { path: Path }) {
  return (
    <span className="pips" aria-hidden="true">
      {([0, 1, 2] as Lane[]).map((lane) => (
        <span key={lane} className="pips__lane">
          {[1, 2, 3, 4, 5].map((t) => (
            <span key={t} className="pips__pip" data-on={path[lane]! >= t || undefined} />
          ))}
        </span>
      ))}
    </span>
  );
}

/**
 * Three lanes of upgrade tiles. Any tap gives a legal path (clickTier); arrow keys move focus.
 * `maxTier` 4 limits the grid to ordinary towers; `bans` disables banned tiers.
 */
export function LaneGrid({
  family,
  table,
  path,
  onTap,
  maxTier = 5,
  bans,
  label,
}: {
  family: FamilyData;
  table: PriceTable;
  path: Path;
  onTap: (lane: Lane, tier: number) => void;
  maxTier?: number;
  bans?: ReadonlySet<string>;
  label?: string;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [focusAt, setFocusAt] = useState<[number, number]>([mainLane(path) ?? 0, 0]);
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
    <div className="lanes" ref={grid} role="group" aria-label={label}>
      {([0, 1, 2] as Lane[]).map((lane) => (
        <div key={lane} className="lanes__lane" role="group" aria-label={`${LANE_NAMES[lane]} path`}>
          <span className="lanes__label" aria-hidden="true">
            {LANE_NAMES[lane]}
          </span>
          {[1, 2, 3, 4, 5].map((tier) => {
            const u = family.upgrades[lane]![tier - 1]!;
            const bought = path[lane]! >= tier;
            const price = formatCash(table.upgrades[lane]![tier - 1]!.hi);
            const banned = bans?.has(`${lane}-${tier}`) ?? false;
            const locked = tier > maxTier || banned;
            return (
              <button
                key={tier}
                type="button"
                className="tier"
                data-cell={`${lane}-${tier - 1}`}
                data-locked={locked || undefined}
                tabIndex={focusAt[0] === lane && focusAt[1] === tier - 1 ? 0 : -1}
                aria-pressed={bought}
                aria-disabled={locked || undefined}
                aria-label={`${LANE_NAMES[lane]} tier ${tier}: ${u.name}, ${price}${banned ? ', banned' : tier > maxTier ? ', not for sacrifice' : ''}`}
                title={`${u.name} (${price})`}
                onFocus={() => setFocusAt([lane, tier - 1])}
                onKeyDown={onKey}
                onClick={() => !locked && onTap(lane, tier)}
              >
                <span className="tier__n" aria-hidden="true">
                  {tier}
                </span>
                <GameIcon src={upgradeIcon(family.id, lane, tier)} alt="" size={40} fallback={tier} />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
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

/** Add or edit a tower group: in-game style lanes, count, and an optional actual price paid. */
export function CrosspathEditor({ family, table, initial, mode, onSave, onCancel, onRemove, title }: Props) {
  const [path, setPath] = useState<Path>(initial.path);
  const [count, setCount] = useState(initial.count);
  const [paid, setPaid] = useState<number | null>(initial.paid);
  const [note, setNote] = useState('');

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
  const quick = (p: Path) => {
    setPath(p);
    setNote('');
  };

  return (
    <div className="xpath" role="group" aria-label={title ?? (mode === 'new' ? 'New tower' : 'Edit tower')}>
      <div className="xpath__head">
        <span className="xpath__art">
          <GameIcon src={towerIcon(family.id, path)} alt="" size={56} fallback={family.tower} />
        </span>
        <div className="xpath__id">
          <div className="xpath__path num" aria-live="polite">
            {formatPath(path)}
          </div>
          <div className="xpath__name">{upgradeName(family, path)}</div>
        </div>
        <div className="xpath__price">
          <span className="num">{formatCash(each)}</span> <span className="muted">each</span>
          {delta !== null && delta > 0 && (
            <div className="muted num xpath__delta">
              Upgrade from {formatPath(initial.path)}: {formatCash(delta)}
            </div>
          )}
        </div>
      </div>

      <LaneGrid family={family} table={table} path={path} onTap={tap} />
      <div className="xpath__note" aria-live="polite">
        {note}
      </div>

      {mode === 'new' && (
        <div className="xpath__quick" role="group" aria-label="Quick pick">
          <Btn size="sm" onClick={() => quick(best)} aria-pressed={pathKey(path) === pathKey(best)}>
            Most cash: {formatPath(best)}
          </Btn>
          <Btn size="sm" onClick={() => quick([0, 0, 0])} aria-pressed={pathKey(path) === '000'}>
            Base 0-0-0
          </Btn>
        </div>
      )}

      <div className="xpath__fields">
        {mode === 'new' && (
          <div className="field">
            <span className="field__label" id="new-count">
              How many
            </span>
            <Stepper value={count} onChange={setCount} labelledBy="new-count" />
          </div>
        )}
        <details className="disclosure xpath__paid" open={paid !== null}>
          <summary>Price actually paid</summary>
          <NumberField
            label="Paid per tower"
            name="editor-paid"
            value={paid}
            onCommit={setPaid}
            parse={parseCash}
            format={formatCash}
            placeholder={`Standard: ${formatCash(each)}`}
            hint="Leave blank for the standard price. Use after discounts."
          />
        </details>
      </div>

      {isT5(path) && mode === 'new' && (
        <p className="field__hint">
          T5s beyond one per path count as extra T5s and need an allowance in game settings.
        </p>
      )}

      <div className="xpath__actions">
        <Btn
          variant="primary"
          icon={mode === 'new' ? 'plus' : 'check'}
          onClick={() => onSave({ path, count, paid })}
        >
          {mode === 'new' ? `Add ${count} tower${count > 1 ? 's' : ''}` : 'Save'}
        </Btn>
        <Btn onClick={onCancel}>Cancel</Btn>
        {onRemove && (
          <Btn variant="danger" icon="trash" className="xpath__remove" onClick={onRemove}>
            Remove
          </Btn>
        )}
      </div>
    </div>
  );
}

export const pathEquals = (a: Path, b: Path) => pathKey(a) === pathKey(b);
