import { useState } from 'react';
import { formatCash, formatNumber, parseCash, parseCount, parsePops } from '../domain/money';
import { formatPath, isT5, t5Lane, type Lane } from '../domain/paths';
import { evaluateRange, powerForDegree, type UncertainFactor } from '../domain/power';
import { analyzeSetup, groupCost, sliderMax, type SetupAnalysis, type TowerGroup } from '../domain/setup';
import { familyState } from '../app/schema';
import { baseIcon, towerIcon, upgradeIcon } from './assets';
import { Btn } from './Btn';
import { useServices, useStoreState, useValidity } from './context';
import { CrosspathEditor, Pips, upgradeName, type EditorValue } from './CrosspathEditor';
import { GameIcon } from './GameIcon';
import { Glyph } from './glyphs';
import { NumberField } from './NumberField';
import { Stepper } from './Stepper';

export const FACTOR_TEXT: Record<UncertainFactor, string> = {
  rounding: 'power rounding unverified',
  extraT5Cash: 'extra T5 cash unverified',
  easyPrices: 'Easy prices unverified',
};

/** Progress toward the next degree, as a fraction. Decorative companion to the numbers beside it. */
function Meter({ value, label }: { value: number; label: string }) {
  return (
    <div className="meter" aria-hidden="true" title={label}>
      <span
        className="meter__fill"
        style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }}
      />
    </div>
  );
}

function NowCard({ analysis }: { analysis: SetupAnalysis }) {
  const { profile } = useServices();
  const { invalid } = useValidity();
  const [first] = invalid.values();
  if (first) {
    return (
      <div className="now">
        <div className="now__line">
          <span className="now__eyebrow">Degree now</span>
          <span className="now__degree">Degree –</span>
        </div>
        <span className="chip chip--error">
          <Glyph name="alert" /> {first} needs fixing
        </span>
      </div>
    );
  }
  const blocking = analysis.issues.find((i) => i.severity === 'error');
  const range = evaluateRange(profile, analysis.powerInput);
  const { low, high } = range;
  const floor = powerForDegree(profile, low.degree);
  const nextAt = low.degree < 100 ? powerForDegree(profile, low.degree + 1) : floor;
  const next = low.degree < 100 ? nextAt - low.total : 0;
  const progress = low.degree < 100 ? (low.total - floor) / (nextAt - floor) : 1;
  const cap = (c: { raw: number; capped: number; cap: number | null }) =>
    c.cap === null ? formatNumber(c.capped) : `${formatNumber(c.capped)} / ${formatNumber(c.cap)}`;
  const over =
    [low.damage, low.cash, low.extraT5].reduce((s, c) => s + Math.max(0, c.raw - c.capped), 0) +
    Math.max(0, low.sum - low.total);
  const buildable = analysis.missing.length === 0;
  return (
    <div className="stack stack--tight">
      <div className="now" data-buildable={buildable}>
        <div className="now__line">
          <span className="now__eyebrow">{buildable ? 'Degree now' : 'Projected degree'}</span>
          <span className="now__degree">
            Degree {low.degree}
            {high.degree !== low.degree && `–${high.degree}`}
          </span>
        </div>
        <div className="now__progress">
          <Meter
            value={progress}
            label={`${formatNumber(low.total - floor)} of ${formatNumber(nextAt - floor)} power toward the next degree`}
          />
          <span className="now__power num">
            {formatNumber(low.total)} power
            {next > 0 && ` · ${formatNumber(next)} to Degree ${low.degree + 1}`}
          </span>
        </div>
        {range.factors.length > 0 && (
          <span className="now__note">
            <Glyph name="info" />
            Range: {range.factors.map((f) => FACTOR_TEXT[f]).join(', ')}
          </span>
        )}
      </div>
      {blocking && (
        <p className="callout callout--error">
          <Glyph name="alert" />
          <span>{blocking.message}</span>
        </p>
      )}
      {analysis.issues
        .filter((i) => i.severity === 'note')
        .map((i) => (
          <p key={i.message} className="field__hint">
            {i.message}
          </p>
        ))}
      <details className="disclosure">
        <summary>Power breakdown</summary>
        <table className="table table--facts">
          <tbody>
            <tr>
              <th scope="row">Pops and income</th>
              <td>{cap(low.damage)}</td>
            </tr>
            <tr>
              <th scope="row">Sacrifice cash and slider</th>
              <td>{cap(low.cash)}</td>
            </tr>
            <tr>
              <th scope="row">Extra T5s ({analysis.extraT5})</th>
              <td>{cap(low.extraT5)}</td>
            </tr>
            <tr>
              <th scope="row">Totems</th>
              <td>{cap(low.totems)}</td>
            </tr>
            <tr className="table__total">
              <th scope="row">Total</th>
              <td>
                {formatNumber(low.total)} / {formatNumber(profile.rules.maxInvestment)}
              </td>
            </tr>
            {over > 0 && (
              <tr>
                <th scope="row">Above caps (no effect)</th>
                <td>{formatNumber(over)}</td>
              </tr>
            )}
            <tr>
              <th scope="row">Already spent on these towers</th>
              <td>
                {formatCash(analysis.historical.hi)}
                {analysis.historical.lo !== analysis.historical.hi && ' (est.)'}
              </td>
            </tr>
          </tbody>
        </table>
      </details>
    </div>
  );
}

function RequiredT5s({ analysis, onEdit }: { analysis: SetupAnalysis; onEdit: (g: TowerGroup) => void }) {
  const { store } = useServices();
  const { workspace } = useStoreState();
  const fam = familyState(workspace);
  const f = analysis.family;
  const itemized = fam.setup.accounting === 'itemized';
  return (
    <div className="block">
      <div className="block__head">
        <h3 className="block__title">Required T5s</h3>
        {analysis.missing.length > 0 && (
          <Btn
            size="sm"
            icon="check"
            onClick={() => store.dispatch({ type: 'ownAllT5s' }, { label: 'All three T5s marked as built' })}
          >
            Mark all built
          </Btn>
        )}
      </div>
      <div className="t5s">
        {analysis.coverage.map((c) => {
          const group = fam.setup.towers.find((g) => g.id === c.groupId);
          const u = f.upgrades[c.lane]![4]!;
          return (
            <div key={c.lane} className="t5" data-owned={c.covered}>
              <button
                type="button"
                className="t5__toggle"
                aria-pressed={c.covered}
                aria-label={`${u.name}: ${c.covered ? 'built' : `not built, ${formatCash(c.cheapestCost.hi)}`}`}
                onClick={() =>
                  store.dispatch(
                    { type: 'toggleT5', lane: c.lane as Lane },
                    { label: c.covered ? `${u.name} marked as not built` : `${u.name} marked as built` },
                  )
                }
              >
                <span className="t5__face">
                  <span className="t5__art">
                    <GameIcon src={upgradeIcon(f.id, c.lane, 5)} alt="" size={48} fallback="T5" />
                    <span className="t5__badge" aria-hidden="true">
                      <Glyph name={c.covered ? 'check' : 'plus'} />
                    </span>
                  </span>
                  <span className="t5__name">{u.name}</span>
                  {!c.covered && (
                    <span className="t5__status num">
                      Not built<span className="t5__sep"> · </span>
                      <span className="t5__price">{formatCash(c.cheapestCost.hi)}</span>
                    </span>
                  )}
                </span>
              </button>
              {itemized && c.covered && group && (
                <button
                  type="button"
                  className="t5__path"
                  aria-label={`Edit ${u.name}: ${formatPath(group.path)}`}
                  onClick={() => onEdit(group)}
                >
                  <span className="num">{formatPath(group.path)}</span>
                  <Glyph name="edit" />
                </button>
              )}
              {/* Keeps tiles level when some T5s are built and some are not. */}
              {itemized && !c.covered && <span className="t5__path t5__path--slot" aria-hidden="true" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TowerRow({
  g,
  analysis,
  required,
  onEdit,
  onDuplicate,
}: {
  g: TowerGroup;
  analysis: SetupAnalysis;
  required: boolean;
  onEdit: () => void;
  onDuplicate: () => void;
}) {
  const { store } = useServices();
  const fam = analysis.family;
  const cost = groupCost(analysis.table, g);
  const name = upgradeName(fam, g.path);
  const path = formatPath(g.path);
  return (
    <li className="tower">
      <span className="tower__art">
        <GameIcon src={towerIcon(fam.id, g.path)} alt="" size={44} fallback={fam.tower} />
      </span>
      <button type="button" className="tower__what" aria-label={`Edit ${path} ${name}`} onClick={onEdit}>
        <span className="tower__id">
          <span className="tower__path">{path}</span>
          <Pips path={g.path} />
        </span>
        <span className="tower__name">
          {name}
          {isT5(g.path) && (required ? ` · 1 required + ${g.count - 1} extra` : ' · extra T5')}
        </span>
      </button>
      <Stepper
        value={g.count}
        label={`${path} ${name}`}
        size="sm"
        onChange={(n) =>
          store.dispatch(
            { type: 'updateTower', id: g.id, patch: { count: n } },
            { coalesce: `count-${g.id}` },
          )
        }
      />
      <div className="tower__price num">
        {formatCash(cost.hi)}
        {g.paid !== null && <small>paid</small>}
      </div>
      <div className="tower__actions">
        <Btn
          variant="quiet"
          size="sm"
          iconOnly
          icon="duplicate"
          aria-label={`Add more like ${path}`}
          onClick={onDuplicate}
        />
        <Btn
          variant="quiet"
          size="sm"
          iconOnly
          icon="close"
          aria-label={`Remove ${path}`}
          onClick={() => store.dispatch({ type: 'removeTower', id: g.id }, { label: `Removed ${path}` })}
        />
      </div>
    </li>
  );
}

type Editing = { kind: 'new'; seed: EditorValue } | { kind: 'edit'; id: string } | null;
const NEW: EditorValue = { path: [0, 0, 0], count: 1, paid: null };

function Towers({
  analysis,
  editing,
  setEditing,
}: {
  analysis: SetupAnalysis;
  editing: Editing;
  setEditing: (v: Editing) => void;
}) {
  const { store } = useServices();
  const { workspace } = useStoreState();
  const fam = familyState(workspace);
  const f = analysis.family;
  // A single required T5 lives in the strip above; everything else is listed here.
  const requiredIds = new Set(analysis.coverage.map((c) => c.groupId));
  const shown = fam.setup.towers.filter((g) => !requiredIds.has(g.id) || g.count > 1);
  const save = (g: TowerGroup | null, v: EditorValue) => {
    if (!g) {
      store.dispatch(
        { type: 'addTower', path: v.path, count: v.count, paid: v.paid },
        { label: `Added ${v.count} x ${formatPath(v.path)}` },
      );
    } else {
      store.dispatch(
        { type: 'updateTower', id: g.id, patch: { path: v.path, paid: v.paid } },
        { label: `Edited ${formatPath(g.path)}` },
      );
    }
    setEditing(null);
  };
  const editingGroup =
    editing?.kind === 'edit' ? (fam.setup.towers.find((g) => g.id === editing.id) ?? null) : null;
  const adding = editing?.kind === 'new';
  return (
    <div className="block">
      <div className="block__head">
        <h3 className="block__title">
          Sacrifice towers
          {shown.length > 0 && (
            <span className="block__count num">
              {shown.reduce((n, g) => n + g.count - (requiredIds.has(g.id) ? 1 : 0), 0)}
            </span>
          )}
        </h3>
        {!adding && shown.length > 0 && (
          <Btn size="sm" icon="plus" onClick={() => setEditing({ kind: 'new', seed: NEW })}>
            Add towers
          </Btn>
        )}
      </div>
      {shown.length === 0 && !adding && (
        <Btn className="empty" onClick={() => setEditing({ kind: 'new', seed: NEW })}>
          <GameIcon src={baseIcon(f.id)} alt="" size={44} fallback="" />
          <span className="empty__text">
            <strong>Add towers</strong>
            <span className="empty__sub">{f.tower}s you’ll sacrifice</span>
          </span>
          <Glyph name="plus" />
        </Btn>
      )}
      {shown.length > 0 && (
        <ul className="towers">
          {shown.map((g) =>
            editing?.kind === 'edit' && editing.id === g.id ? null : (
              <TowerRow
                key={g.id}
                g={g}
                analysis={analysis}
                required={requiredIds.has(g.id)}
                onEdit={() => setEditing({ kind: 'edit', id: g.id })}
                onDuplicate={() =>
                  setEditing({ kind: 'new', seed: { path: g.path, count: 1, paid: g.paid } })
                }
              />
            ),
          )}
        </ul>
      )}
      {adding && (
        <CrosspathEditor
          key={formatPath(editing.seed.path)}
          family={f}
          table={analysis.table}
          initial={editing.seed}
          mode="new"
          onSave={(v) => save(null, v)}
          onCancel={() => setEditing(null)}
        />
      )}
      {editingGroup && (
        <CrosspathEditor
          key={editingGroup.id}
          family={f}
          table={analysis.table}
          initial={{ path: editingGroup.path, count: editingGroup.count, paid: editingGroup.paid }}
          mode="edit"
          title={t5Lane(editingGroup.path) !== null ? 'Edit T5' : undefined}
          onSave={(v) => save(editingGroup, v)}
          onCancel={() => setEditing(null)}
          onRemove={() => {
            store.dispatch(
              { type: 'removeTower', id: editingGroup.id },
              { label: `Removed ${formatPath(editingGroup.path)}` },
            );
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function QuickTotal() {
  const { profile, store } = useServices();
  const { workspace } = useStoreState();
  const fam = familyState(workspace);
  const q = fam.setup.total;
  // A tower list converts to totals without loss; totals can never rebuild a list.
  const list = fam.setup.towers.length
    ? analyzeSetup(profile, workspace.active, { ...fam.setup, accounting: 'itemized' }, workspace.game)
    : null;
  const fromList = list && {
    cash: list.ordinaryCash.lo,
    t5Owned: list.coverage.map((c) => c.covered) as [boolean, boolean, boolean],
    extraT5: list.extraT5,
  };
  const same =
    fromList &&
    fromList.cash === q.cash &&
    fromList.extraT5 === q.extraT5 &&
    fromList.t5Owned.every((v, i) => v === q.t5Owned[i]);
  return (
    <div className="block">
      <div className="grid-2">
        <NumberField
          label="Paid for other towers"
          name="quickCash"
          value={q.cash}
          onCommit={(v) =>
            store.dispatch(
              { type: 'setSetup', patch: { total: { ...q, cash: v } } },
              { coalesce: 'quickCash' },
            )
          }
          parse={parseCash}
          format={formatCash}
          placeholder="e.g. 250k"
          hint="Everything except the three required T5s"
        />
        {workspace.game.extraT5Allowance > 0 && (
          <NumberField
            label="Extra T5s"
            name="quickExtra"
            value={q.extraT5}
            onCommit={(v) =>
              store.dispatch(
                { type: 'setSetup', patch: { total: { ...q, extraT5: v ?? 0 } } },
                { coalesce: 'quickExtra' },
              )
            }
            parse={(s) => parseCount(s, 50)}
            format={String}
            inputMode="numeric"
            stepper={{ min: 0, max: workspace.game.extraT5Allowance, start: () => 0 }}
          />
        )}
      </div>
      {fromList && (
        <div className="sync">
          <p>
            Tower list: <strong className="num">{formatCash(fromList.cash)}</strong> in other towers,{' '}
            {fromList.t5Owned.filter(Boolean).length} of 3 T5s
            {fromList.extraT5 ? ` + ${fromList.extraT5} extra` : ''}.
          </p>
          {!same && (
            <Btn
              size="sm"
              icon="copy"
              onClick={() =>
                store.dispatch(
                  { type: 'setSetup', patch: { total: fromList } },
                  { label: 'Copied totals from your tower list' },
                )
              }
            >
              Use these totals
            </Btn>
          )}
        </div>
      )}
    </div>
  );
}

function Counters({ analysis }: { analysis: SetupAnalysis }) {
  const { profile, store } = useServices();
  const { workspace } = useStoreState();
  const s = familyState(workspace).setup;
  const chimps = workspace.game.difficulty === 'chimps';
  const C = analysis.table.paragon;
  const S = analysis.ordinaryCash.lo;
  const usefulSlider = Math.max(0, Math.ceil((84 * C - 21 * S) / 20));
  const set = (patch: Partial<typeof s>, key: string) =>
    store.dispatch({ type: 'setSetup', patch }, { coalesce: key });
  return (
    <div className="block">
      <NumberField
        label="Pops"
        name="pops"
        value={s.pops}
        onCommit={(v) => set({ pops: v }, 'pops')}
        parse={parsePops}
        format={formatNumber}
        placeholder="e.g. 1.5m"
        unit="pops"
        hint="From every tower you’ll sacrifice, T5s included"
      />
      <details className="disclosure">
        <summary>More inputs</summary>
        <div className="grid-2">
          {!chimps && (
            <NumberField
              label="Bonus income"
              name="income"
              value={s.income}
              onCommit={(v) => set({ income: v }, 'income')}
              parse={parseCash}
              format={formatCash}
              placeholder="$0"
              hint="Qualifying income from these towers, worth 4× pops"
            />
          )}
          <NumberField
            label="Cash slider"
            name="slider"
            value={s.slider}
            onCommit={(v) => set({ slider: v }, 'slider')}
            parse={parseCash}
            format={formatCash}
            placeholder="$0"
            action={{ label: 'Max', value: usefulSlider }}
            hint={`Useful up to ${formatCash(usefulSlider)}. The game allows about ${formatCash(sliderMax(profile, C))} (unverified).`}
          />
        </div>
      </details>
    </div>
  );
}

export function SetupPanel({ analysis }: { analysis: SetupAnalysis }) {
  const { store } = useServices();
  const { workspace } = useStoreState();
  const fam = familyState(workspace);
  const [editing, setEditing] = useState<Editing>(null);
  const mode = fam.setup.accounting;
  return (
    <section className="panel setup" aria-labelledby="setup-title">
      <header className="panel__head">
        <h2 id="setup-title" className="panel__title">
          Your setup
        </h2>
        <div className="seg" role="group" aria-label="How to enter sacrifices">
          {(['itemized', 'total'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => {
                setEditing(null);
                store.dispatch(
                  { type: 'setSetup', patch: { accounting: m } },
                  { label: m === 'total' ? 'Using a quick total' : 'Using tower list' },
                );
              }}
            >
              {m === 'itemized' ? 'Tower list' : 'Quick total'}
            </button>
          ))}
        </div>
      </header>
      <NowCard analysis={analysis} />
      <RequiredT5s analysis={analysis} onEdit={(g) => setEditing({ kind: 'edit', id: g.id })} />
      {mode === 'itemized' ? (
        <Towers analysis={analysis} editing={editing} setEditing={setEditing} />
      ) : (
        <QuickTotal />
      )}
      <Counters analysis={analysis} />
    </section>
  );
}
