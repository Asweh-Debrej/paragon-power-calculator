import { useState } from 'react';
import { formatCash, formatNumber, parseCash, parseCount, parsePops } from '../domain/money';
import { formatPath, isT5, t5Lane, type Lane } from '../domain/paths';
import { evaluateRange, powerForDegree, type UncertainFactor } from '../domain/power';
import { groupCost, sliderMax, type SetupAnalysis, type TowerGroup } from '../domain/setup';
import { familyState } from '../app/schema';
import { towerIcon, upgradeIcon } from './assets';
import { useServices, useStoreState, useValidity } from './context';
import { CrosspathEditor, Stepper, upgradeName, type EditorValue } from './CrosspathEditor';
import { GameIcon } from './GameIcon';
import { Glyph } from './glyphs';
import { NumberField } from './NumberField';

export const FACTOR_TEXT: Record<UncertainFactor, string> = {
  rounding: 'power rounding unverified',
  extraT5Cash: 'extra T5 cash unverified',
  easyPrices: 'Easy prices unverified',
};

function NowLine({ analysis }: { analysis: SetupAnalysis }) {
  const { profile } = useServices();
  const { invalid } = useValidity();
  const [first] = invalid.values();
  if (first) {
    return (
      <div className="now">
        <span className="now__degree">Degree –</span>
        <span className="chip chip--error">Fix {first}</span>
      </div>
    );
  }
  const blocking = analysis.issues.find((i) => i.severity === 'error');
  const range = evaluateRange(profile, analysis.powerInput);
  const { low, high } = range;
  const next = low.degree < 100 ? powerForDegree(profile, low.degree + 1) - low.total : 0;
  const cap = (c: { raw: number; capped: number; cap: number | null }) =>
    c.cap === null ? formatNumber(c.capped) : `${formatNumber(c.capped)} / ${formatNumber(c.cap)}`;
  const over =
    [low.damage, low.cash, low.extraT5].reduce((s, c) => s + Math.max(0, c.raw - c.capped), 0) +
    Math.max(0, low.sum - low.total);
  return (
    <div className="stack" style={{ gap: 'var(--space-2)' }}>
      <div className="now">
        <div>
          <span className="sr-only">Current degree: </span>
          <span className="now__degree">
            Degree {low.degree}
            {high.degree !== low.degree && `–${high.degree}`}
          </span>{' '}
          <span className="now__power num">
            {formatNumber(low.total)} power
            {next > 0 && ` · ${formatNumber(next)} to Degree ${low.degree + 1}`}
          </span>
        </div>
        <div className="row">
          {analysis.missing.length > 0 && (
            <span className="chip chip--warn">
              {analysis.missing.length === 3
                ? 'No T5s yet'
                : `${analysis.missing.length} T5${analysis.missing.length > 1 ? 's' : ''} missing`}
              : degree once placed
            </span>
          )}
          {range.factors.length > 0 && (
            <span className="chip chip--warn">
              Estimate: {range.factors.map((f) => FACTOR_TEXT[f]).join(', ')}
            </span>
          )}
          {analysis.estimateNotes.slice(0, 1).map((n) => (
            <span key={n} className="chip chip--info">
              {n.startsWith('Quick total') ? 'Quick total' : 'Estimate'}
            </span>
          ))}
        </div>
      </div>
      {blocking && <p className="callout callout--error">{blocking.message}</p>}
      {analysis.issues
        .filter((i) => i.severity === 'note')
        .map((i) => (
          <p key={i.message} className="field__hint">
            {i.message}
          </p>
        ))}
      <details>
        <summary>Power breakdown</summary>
        <table className="table" style={{ marginTop: 'var(--space-1)' }}>
          <tbody>
            <tr>
              <td>Pops and income</td>
              <td>{cap(low.damage)}</td>
            </tr>
            <tr>
              <td>Sacrifice cash and slider</td>
              <td>{cap(low.cash)}</td>
            </tr>
            <tr>
              <td>Extra T5s ({analysis.extraT5})</td>
              <td>{cap(low.extraT5)}</td>
            </tr>
            <tr>
              <td>Totems</td>
              <td>{cap(low.totems)}</td>
            </tr>
            <tr>
              <th scope="row">Total</th>
              <td>
                <strong>
                  {formatNumber(low.total)} / {formatNumber(profile.rules.maxInvestment)}
                </strong>
              </td>
            </tr>
            {over > 0 && (
              <tr>
                <td>Above caps (no effect)</td>
                <td>{formatNumber(over)}</td>
              </tr>
            )}
            <tr>
              <td>Already spent on these towers</td>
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
    <div className="stack" style={{ gap: 'var(--space-2)' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3 className="field__label">Required T5s</h3>
        {analysis.missing.length > 0 && (
          <button
            type="button"
            className="linklike"
            onClick={() => store.dispatch({ type: 'ownAllT5s' }, { label: 'Marked all three T5s as owned' })}
          >
            I own all 3
          </button>
        )}
      </div>
      <div className="t5s">
        {analysis.coverage.map((c) => {
          const group = fam.setup.towers.find((g) => g.id === c.groupId);
          const u = f.upgrades[c.lane]![4]!;
          const press = () => {
            if (itemized && group) onEdit(group);
            else store.dispatch({ type: 'toggleT5', lane: c.lane as Lane });
          };
          return (
            <button
              key={c.lane}
              type="button"
              className="t5"
              aria-pressed={c.covered}
              aria-label={`${u.name}: ${c.covered ? 'owned' : `missing, ${formatCash(c.cheapestCost.hi)}`}${itemized && c.covered ? ', edit' : ''}`}
              onClick={press}
            >
              <GameIcon src={upgradeIcon(f.id, c.lane, 5)} alt="" size={40} fallback="T5" />
              <span className="t5__name">{u.name}</span>
              {c.covered ? (
                <span className="t5__status--owned">
                  <span aria-hidden="true">✓ </span>Owned {group ? formatPath(group.path) : ''}
                </span>
              ) : (
                <span className="t5__status--missing num">Missing · {formatCash(c.cheapestCost.hi)}</span>
              )}
            </button>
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
}: {
  g: TowerGroup;
  analysis: SetupAnalysis;
  required: boolean;
  onEdit: () => void;
}) {
  const { store } = useServices();
  const fam = analysis.family;
  const cost = groupCost(analysis.table, g);
  const name = upgradeName(fam, g.path);
  return (
    <li className="tower">
      <GameIcon src={towerIcon(fam.id, g.path)} alt="" size={32} fallback={formatPath(g.path)} />
      <div className="tower__what">
        <div className="tower__path">{formatPath(g.path)}</div>
        <div className="tower__name">
          {name}
          {isT5(g.path) && (required ? ` · 1 required + ${g.count - 1} extra` : ' · extra T5')}
        </div>
      </div>
      <Stepper
        value={g.count}
        label={`${formatPath(g.path)} ${name}`}
        onChange={(n) =>
          store.dispatch(
            { type: 'updateTower', id: g.id, patch: { count: n } },
            { coalesce: `count-${g.id}` },
          )
        }
      />
      <div className="tower__price">
        {formatCash(cost.hi)}
        <small>{g.paid !== null ? 'paid' : 'est.'}</small>
      </div>
      <div className="tower__actions">
        <button type="button" className="icon-btn" aria-label={`Edit ${formatPath(g.path)}`} onClick={onEdit}>
          <Glyph name="edit" />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={`Remove ${formatPath(g.path)}`}
          onClick={() =>
            store.dispatch({ type: 'removeTower', id: g.id }, { label: `Removed ${formatPath(g.path)}` })
          }
        >
          <Glyph name="close" />
        </button>
      </div>
    </li>
  );
}

function Towers({
  analysis,
  editing,
  setEditing,
}: {
  analysis: SetupAnalysis;
  editing: string | 'new' | null;
  setEditing: (v: string | 'new' | null) => void;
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
    editing && editing !== 'new' ? (fam.setup.towers.find((g) => g.id === editing) ?? null) : null;
  return (
    <div className="stack" style={{ gap: 'var(--space-2)' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3 className="field__label">Sacrifice towers</h3>
        {editing !== 'new' && (
          <button type="button" className="btn btn--small" onClick={() => setEditing('new')}>
            <Glyph name="plus" /> Add towers
          </button>
        )}
      </div>
      {shown.length === 0 && editing !== 'new' && (
        <p className="field__hint">
          None yet. Ordinary towers add their paid cash; tiers themselves give no power since v57.
        </p>
      )}
      {shown.length > 0 && (
        <ul className="towers">
          {shown.map((g) =>
            editing === g.id ? null : (
              <TowerRow
                key={g.id}
                g={g}
                analysis={analysis}
                required={requiredIds.has(g.id)}
                onEdit={() => setEditing(g.id)}
              />
            ),
          )}
        </ul>
      )}
      {editing === 'new' && (
        <CrosspathEditor
          family={f}
          table={analysis.table}
          initial={{ path: [0, 0, 0], count: 1, paid: null }}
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
  const { store } = useServices();
  const { workspace } = useStoreState();
  const fam = familyState(workspace);
  const q = fam.setup.total;
  return (
    <div className="grid-2">
      <NumberField
        label="Paid for other towers"
        name="quickCash"
        value={q.cash}
        onCommit={(v) =>
          store.dispatch({ type: 'setSetup', patch: { total: { ...q, cash: v } } }, { coalesce: 'quickCash' })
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
        />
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
    <div className="stack" style={{ gap: 'var(--space-2)' }}>
      <NumberField
        label="Pops"
        name="pops"
        value={s.pops}
        onCommit={(v) => set({ pops: v }, 'pops')}
        parse={parsePops}
        format={formatNumber}
        placeholder="0"
        hint="Combined pops of every tower of this type that will be sacrificed, including the T5s"
      />
      <details>
        <summary>More inputs</summary>
        <div className="grid-2" style={{ marginTop: 'var(--space-2)' }}>
          {!chimps && (
            <NumberField
              label="Bonus income"
              name="income"
              value={s.income}
              onCommit={(v) => set({ income: v }, 'income')}
              parse={parseCash}
              format={formatCash}
              placeholder="0"
              hint="Qualifying cash these towers generated (counts 4x pops)"
            />
          )}
          <NumberField
            label="Cash slider (to check)"
            name="slider"
            value={s.slider}
            onCommit={(v) => set({ slider: v }, 'slider')}
            parse={parseCash}
            format={formatCash}
            placeholder="0"
            action={{ label: 'Max', value: usefulSlider }}
            hint={`Max useful now: ${formatCash(usefulSlider)}. The slider itself goes to about ${formatCash(sliderMax(profile, C))} (unverified).`}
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
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const mode = fam.setup.accounting;
  return (
    <section className="stack" aria-labelledby="setup-title">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 id="setup-title" className="section-title">
          Your setup
        </h2>
        <div className="segmented" role="group" aria-label="How to enter sacrifices">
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
      </div>
      <NowLine analysis={analysis} />
      <RequiredT5s analysis={analysis} onEdit={(g) => setEditing(g.id)} />
      {mode === 'itemized' ? (
        <Towers analysis={analysis} editing={editing} setEditing={setEditing} />
      ) : (
        <QuickTotal />
      )}
      <Counters analysis={analysis} />
    </section>
  );
}
