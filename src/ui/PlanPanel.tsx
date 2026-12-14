import { useMemo } from 'react';
import {
  formatCash,
  formatNumber,
  formatShort,
  parseCash,
  parseCount,
  parsePops,
  type Parsed,
} from '../domain/money';
import { LANE_NAMES, type Lane } from '../domain/paths';
import { evaluateRange } from '../domain/power';
import type { SetupAnalysis } from '../domain/setup';
import type { SolveOutcome, SolveRequest } from '../solver/search';
import { cheapestOrder, type Route } from '../solver/routes';
import { familyState, type PlanPrefs } from '../app/schema';
import type { Done, SolverState } from '../app/solverClient';
import { suggestions, type Suggestion } from '../app/suggest';
import { upgradeIcon } from './assets';
import { Btn } from './Btn';
import { useServices, useSolverState, useStoreState, useValidity } from './context';
import { GameIcon } from './GameIcon';
import { Glyph } from './glyphs';
import { NumberField } from './NumberField';
import { RouteView } from './RouteView';

type Routes = Extract<SolveOutcome, { kind: 'routes' }>;

const parseDegree = (s: string): Parsed => {
  const p = parseCount(s, 100);
  if (p.kind === 'ok' && p.value < 1) return { kind: 'error', message: 'Degrees run from 1 to 100' };
  if (p.kind === 'error' && /large/.test(p.message))
    return { kind: 'error', message: 'Degrees run from 1 to 100' };
  return p;
};

export function primaryRoute(o: Routes, plan: PlanPrefs): Route {
  if (plan.towerCap !== null) {
    const within = o.frontier.filter((r) => r.newTowers <= plan.towerCap!).sort(cheapestOrder);
    if (within[0]) return within[0];
  }
  return plan.preference === 'easy' ? o.easy : o.cheapest;
}

const towersText = (n: number) => `${n} new tower${n === 1 ? '' : 's'}`;

/** Easy and Cheapest as cards that show what each choice costs, so the trade-off is visible before choosing. */
function Prefs({ outcome, dim }: { outcome: Routes | null; dim: boolean }) {
  const { store } = useServices();
  const { workspace } = useStoreState();
  const plan = familyState(workspace).plan;
  const set = (patch: Partial<PlanPrefs>) => store.dispatch({ type: 'setPlan', patch });
  const same = outcome && outcome.easy.key === outcome.cheapest.key;
  const save = outcome ? outcome.easy.cashHi - outcome.cheapest.cashHi : 0;
  const capped = plan.towerCap !== null && outcome ? primaryRoute(outcome, plan) : null;
  return (
    <div className="prefs" role="group" aria-label="Route preference" data-dim={dim || undefined}>
      <button
        type="button"
        className="pref"
        aria-pressed={plan.towerCap === null && plan.preference === 'easy'}
        onClick={() => set({ preference: 'easy', towerCap: null })}
      >
        <span className="pref__title">Easy</span>
        <span className="pref__meta num">
          {outcome
            ? `${towersText(outcome.easy.newTowers)} · ${formatCash(outcome.easy.cashHi)}`
            : 'Fewest new towers'}
        </span>
      </button>
      <button
        type="button"
        className="pref"
        aria-pressed={plan.towerCap === null && plan.preference === 'cheapest'}
        onClick={() => set({ preference: 'cheapest', towerCap: null })}
      >
        <span className="pref__title">
          Cheapest
          {outcome && !same && save > 0 && <span className="pref__save num">−{formatShort(save)}</span>}
        </span>
        <span className="pref__meta num">
          {!outcome
            ? 'Least cash'
            : same
              ? 'Same route as Easy'
              : `${towersText(outcome.cheapest.newTowers)} · ${formatCash(outcome.cheapest.cashHi)}`}
        </span>
      </button>
      {plan.towerCap !== null && (
        <div className="pref pref--static" data-selected="true">
          <span className="pref__title">At most {plan.towerCap} new</span>
          <span className="pref__meta num">{capped ? formatCash(capped.cashHi) : 'From the comparison'}</span>
        </div>
      )}
    </div>
  );
}

const SUGGESTION_TITLE: Record<Suggestion['kind'], string> = {
  first: 'Cheapest Paragon',
  middle: 'Middle ground',
  'cash-max': 'Most from cash',
};

function Explore({
  rows,
  analysis,
}: {
  rows: Extract<SolveOutcome, { kind: 'explore' }>['rows'];
  analysis: SetupAnalysis;
}) {
  const { store } = useServices();
  const picks = useMemo(() => suggestions(rows), [rows]);
  const target = (degree: number) => store.dispatch({ type: 'setPlan', patch: { target: degree } });
  return (
    <div className="result__body">
      <p className="explore__lead">
        <strong>Where to start.</strong> Pick a degree to see the full recipe, or enter your cash.
        {analysis.missing.length > 0 && ' Costs include the missing T5s.'}
      </p>
      {picks.length > 0 ? (
        <div className="suggest">
          {picks.map((s) => (
            <button
              key={s.kind}
              type="button"
              className="suggest__card"
              data-kind={s.kind}
              aria-label={`Plan Degree ${s.degree}: ${formatCash(s.easy.cashHi)}, ${towersText(s.easy.newTowers)}`}
              onClick={() => target(s.degree)}
            >
              <span className="suggest__face">
                <span className="suggest__eyebrow">{SUGGESTION_TITLE[s.kind]}</span>
                <span className="suggest__degree">Degree {s.degree}</span>
                <span className="suggest__cash num">{formatCash(s.easy.cashHi)}</span>
                <span className="suggest__meta num">
                  {towersText(s.easy.newTowers)}
                  {s.cheapest.key !== s.easy.key && (
                    <>
                      <br />
                      or {formatCash(s.cheapest.cashHi)} with {s.cheapest.newTowers}
                    </>
                  )}
                </span>
                <span className="suggest__go">
                  Plan this <Glyph name="arrow" />
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="callout">No degree is reachable with these limits.</p>
      )}
      <details className="disclosure">
        <summary>All degrees</summary>
        <table className="table table--degrees">
          <caption className="sr-only">Cash needed now for each degree</caption>
          <thead>
            <tr>
              <th scope="col">Degree</th>
              <th scope="col">Easiest</th>
              <th scope="col">Cheapest</th>
              <th scope="col">
                <span className="sr-only">Set target</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.degree}>
                <th scope="row">{row.degree}</th>
                {row.easy && row.cheapest ? (
                  <>
                    <td>
                      {formatCash(row.easy.cashHi)}
                      {row.easy.newTowers > 0 && <span className="muted"> · {row.easy.newTowers} new</span>}
                    </td>
                    <td>
                      {row.cheapest.cashHi === row.easy.cashHi ? (
                        <span className="muted">Same</span>
                      ) : (
                        <>
                          {formatCash(row.cheapest.cashHi)}
                          <span className="muted"> · {row.cheapest.newTowers} new</span>
                        </>
                      )}
                    </td>
                  </>
                ) : (
                  <td colSpan={2} className="table__note">
                    {row.popsNeeded !== null
                      ? `Needs ${formatShort(row.popsNeeded)} more pops`
                      : 'Not reachable'}
                  </td>
                )}
                <td>
                  <Btn
                    size="sm"
                    aria-label={`Set target to Degree ${row.degree}`}
                    onClick={() => target(row.degree)}
                  >
                    Target
                  </Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function Outcome({
  analysis,
  done,
  stale,
  request,
}: {
  analysis: SetupAnalysis;
  done: Done;
  stale: boolean;
  request: SolveRequest | null;
}) {
  const { store } = useServices();
  const { workspace } = useStoreState();
  const plan = familyState(workspace).plan;
  const o = done.result.outcome;
  const budget = workspace.game.budget;
  const setPlan = (patch: Partial<PlanPrefs>) => store.dispatch({ type: 'setPlan', patch });
  switch (o.kind) {
    case 'routes': {
      const route = primaryRoute(o, plan);
      return (
        <RouteView
          key={route.key}
          analysis={analysis}
          route={route}
          outcome={o}
          budget={budget}
          target={plan.target}
          stale={stale}
          request={request}
        />
      );
    }
    case 'nothing-affordable':
      return (
        <div className="result__body stack">
          <p className="callout">
            <Glyph name="wallet" />
            <span>
              Buying the Paragon needs <strong>{formatCash(o.needed)}</strong>
              {analysis.missing.length > 0 && ' including the missing T5s'}. You have{' '}
              {formatCash(budget ?? 0)}, so you are <strong>{formatCash(o.needed - (budget ?? 0))}</strong>{' '}
              short.
            </span>
          </p>
        </div>
      );
    case 'unreachable': {
      const r = o.reason;
      const why =
        r.kind === 'cash'
          ? `Degree ${o.target} needs ${formatCash(r.needed)}. You are ${formatCash(r.short)} short.`
          : r.kind === 'pops'
            ? `Degree ${o.target} needs ${formatNumber(r.needed)} more pops, even with the cash slider maxed${workspace.game.extraT5Allowance ? ' and extra T5s' : ''}.`
            : r.kind === 'towers'
              ? `Degree ${o.target} needs at least ${r.needed} new towers within this budget.`
              : r.kind === 'banned'
                ? 'A required T5 is banned, so this Paragon cannot be created.'
                : 'No legal way to create this Paragon with the current setup.';
      return (
        <div className="result__body stack">
          <div className="callout">
            <Glyph name="alert" />
            <div className="stack stack--tight">
              <span>{why}</span>
              <div className="row">
                {o.closest && (
                  <Btn size="sm" icon="target" onClick={() => setPlan({ target: o.closest!.degree })}>
                    Target Degree {o.closest.degree} instead
                  </Btn>
                )}
                {r.kind === 'banned' && (
                  <Btn
                    size="sm"
                    icon="check"
                    onClick={() =>
                      setPlan({
                        bans: plan.bans.filter((b) => !analysis.missing.includes(Number(b[0]) as Lane)),
                      })
                    }
                  >
                    Lift bans on the missing T5 paths
                  </Btn>
                )}
                {r.kind === 'towers' && (
                  <Btn size="sm" onClick={() => setPlan({ maxNewTowers: r.needed })}>
                    Allow {r.needed} new towers
                  </Btn>
                )}
              </div>
            </div>
          </div>
          {o.closest && (
            <>
              <h3 className="block__title">Closest within budget: Degree {o.closest.degree}</h3>
              <RouteView
                key={o.closest.key}
                analysis={analysis}
                route={o.closest}
                outcome={{
                  kind: 'routes',
                  degree: o.closest.degree,
                  frontier: [o.closest],
                  easy: o.closest,
                  cheapest: o.closest,
                }}
                budget={budget}
                target={null}
                stale={stale}
                request={request}
              />
            </>
          )}
        </div>
      );
    }
    case 'explore':
      return <Explore rows={o.rows} analysis={analysis} />;
  }
}

function Limits({ analysis }: { analysis: SetupAnalysis }) {
  const { store } = useServices();
  const { workspace } = useStoreState();
  const plan = familyState(workspace).plan;
  const f = analysis.family;
  const set = (patch: Partial<PlanPrefs>, key?: string) =>
    store.dispatch({ type: 'setPlan', patch }, { coalesce: key });
  const toggleBan = (k: string) =>
    set({ bans: plan.bans.includes(k) ? plan.bans.filter((b) => b !== k) : [...plan.bans, k].sort() });
  const active = (plan.maxNewTowers !== null ? 1 : 0) + (plan.extraPops ? 1 : 0) + (plan.bans.length ? 1 : 0);
  return (
    <details className="disclosure">
      <summary>Limits{active > 0 && <span className="disclosure__count num">{active}</span>}</summary>
      <div className="stack">
        <div className="grid-2">
          <NumberField
            label="Max new towers"
            name="maxNewTowers"
            value={plan.maxNewTowers}
            onCommit={(v) => set({ maxNewTowers: v }, 'maxNew')}
            parse={(s) => parseCount(s, 10_000)}
            format={String}
            inputMode="numeric"
            placeholder="No limit"
            hint="Placement space is never checked"
          />
          <NumberField
            label="Extra pops you will earn first"
            name="extraPops"
            value={plan.extraPops || null}
            onCommit={(v) => set({ extraPops: v ?? 0 }, 'extraPops')}
            parse={parsePops}
            format={formatNumber}
            placeholder="0"
            unit="pops"
            hint="Only if you will wait before buying"
          />
        </div>
        <fieldset className="bans">
          <legend className="field__label">Banned upgrades (events)</legend>
          <div className="lanes lanes--bans">
            {([0, 1, 2] as Lane[]).map((lane) => (
              <div key={lane} className="lanes__lane">
                <span className="lanes__label" aria-hidden="true">
                  {LANE_NAMES[lane]}
                </span>
                {[1, 2, 3, 4, 5].map((tier) => {
                  const k = `${lane}-${tier}`;
                  const banned = plan.bans.includes(k);
                  const u = f.upgrades[lane]![tier - 1]!;
                  return (
                    <button
                      key={k}
                      type="button"
                      className="tier"
                      data-banned={banned || undefined}
                      aria-pressed={!banned}
                      aria-label={`${u.name}: ${banned ? 'banned' : 'allowed'}`}
                      title={u.name}
                      onClick={() => toggleBan(k)}
                    >
                      <span className="tier__n" aria-hidden="true">
                        {tier}
                      </span>
                      <GameIcon src={upgradeIcon(f.id, lane, tier)} alt="" size={36} fallback={tier} />
                      {banned && (
                        <span className="tier__ban" aria-hidden="true">
                          <Glyph name="close" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <span className="field__hint">Tap to ban. Plans never buy a banned upgrade.</span>
        </fieldset>
      </div>
    </details>
  );
}

function assumptions(plan: PlanPrefs, analysis: SetupAnalysis, coop: boolean): string[] {
  return [
    plan.extraPops ? `${formatShort(plan.extraPops)} extra pops allowed` : 'No extra pops',
    plan.maxNewTowers === null ? 'Any number of new towers' : `At most ${plan.maxNewTowers} new towers`,
    plan.bans.length ? `${plan.bans.length} banned upgrade${plan.bans.length > 1 ? 's' : ''}` : null,
    coop ? 'Pooled co-op cash' : null,
    analysis.extraT5 > 0 || analysis.estimateNotes.length ? 'Some values are estimates' : null,
    'Placement space not checked',
  ].filter((x): x is string => !!x);
}

export function PlanPanel({
  analysis,
  currentKey,
  request,
}: {
  analysis: SetupAnalysis;
  currentKey: string | null;
  request: SolveRequest | null;
}) {
  const { profile, store, solver } = useServices();
  const { workspace } = useStoreState();
  const solverState = useSolverState();
  const { invalid } = useValidity();
  const plan = familyState(workspace).plan;
  const g = workspace.game;
  const setPlan = (patch: Partial<PlanPrefs>, key?: string) =>
    store.dispatch({ type: 'setPlan', patch }, { coalesce: key });
  const [firstInvalid] = invalid.values();
  const blocking = analysis.issues.find((i) => i.severity === 'error');
  const nowDegree = useMemo(
    () => (blocking ? 1 : evaluateRange(profile, analysis.powerInput).low.degree),
    [profile, analysis, blocking],
  );

  const view = viewFor(solverState, currentKey);
  const shown = view.kind === 'done' ? view.done : view.kind === 'pending' ? view.previous : null;
  const routes = shown?.result.outcome.kind === 'routes' ? shown.result.outcome : null;
  return (
    <section className="panel plan" id="plan" aria-labelledby="plan-title">
      <header className="panel__head">
        <h2 id="plan-title" className="panel__title">
          Plan
        </h2>
      </header>
      <div className="grid-2 plan__inputs">
        <NumberField
          label="Cash available now"
          name="budget"
          value={g.budget}
          onCommit={(v) => store.dispatch({ type: 'setGame', patch: { budget: v } }, { coalesce: 'budget' })}
          parse={parseCash}
          format={formatCash}
          placeholder="Not set"
          hint="Shared by every Paragon in this game"
        />
        <NumberField
          label="Target degree"
          name="target"
          value={plan.target}
          onCommit={(v) => setPlan({ target: v }, 'target')}
          parse={parseDegree}
          format={String}
          inputMode="numeric"
          placeholder={g.budget !== null ? 'Best you can afford' : 'Not set'}
          stepper={{ min: 1, max: 100, start: () => Math.min(100, nowDegree + 1) }}
          hint={plan.target === null ? 'Optional: blank plans to your cash' : 'Plans always keep this degree'}
        />
      </div>
      <Prefs outcome={routes} dim={view.kind !== 'done'} />
      <div className="assumptions">
        {assumptions(plan, analysis, g.coop).map((a) => (
          <span key={a} className="assumption">
            {a}
          </span>
        ))}
      </div>
      <Limits analysis={analysis} />

      <div className="result" id="plan-result" aria-busy={view.kind === 'pending'} aria-live="off">
        <div className="result__status">
          {firstInvalid ? (
            <span className="chip chip--error">
              <Glyph name="alert" /> Fix {firstInvalid} to see a plan
            </span>
          ) : blocking ? (
            <span className="chip chip--error">
              <Glyph name="alert" /> Fix your setup to see a plan
            </span>
          ) : view.kind === 'pending' ? (
            <span className="chip chip--info chip--busy">Updating</span>
          ) : view.kind === 'error' ? (
            <>
              <span className="chip chip--error">{view.message}</span>
              <Btn size="sm" icon="restore" onClick={() => solver.request(currentKey, request, true)}>
                Retry
              </Btn>
            </>
          ) : view.kind === 'done' && view.done.result.status === 'best-found' ? (
            <span className="chip chip--warn" title={view.done.result.notes.join(' ')}>
              Best found: {view.done.result.notes[0] ?? 'search limited'}
            </span>
          ) : null}
          {analysis.missing.length > 0 && !firstInvalid && (
            <span className="chip chip--warn">Includes the missing T5s</span>
          )}
        </div>
        {firstInvalid || blocking ? null : shown ? (
          <Outcome analysis={analysis} done={shown} stale={view.kind !== 'done'} request={request} />
        ) : view.kind === 'pending' ? (
          <p className="muted result__wait">Working out routes…</p>
        ) : null}
      </div>
    </section>
  );
}

type View =
  | { kind: 'idle' }
  | { kind: 'pending'; previous: Done | null }
  | { kind: 'done'; done: Done }
  | { kind: 'error'; message: string };

/** Only a result for the current snapshot counts as current; anything else is shown as pending. */
function viewFor(s: SolverState, key: string | null): View {
  if (!key) return { kind: 'idle' };
  if (s.status === 'done' && s.key === key) return { kind: 'done', done: s };
  if (s.status === 'error' && s.key === key) return { kind: 'error', message: s.message };
  if (s.status === 'pending') return { kind: 'pending', previous: s.previous };
  if (s.status === 'done') return { kind: 'pending', previous: s };
  return { kind: 'pending', previous: null };
}
