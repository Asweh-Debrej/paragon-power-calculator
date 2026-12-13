import { useState } from 'react';
import type { FamilyData } from '../data/profile';
import {
  formatCash,
  formatNumber,
  formatShort,
  parseCash,
  parseCount,
  parsePops,
  type Parsed,
} from '../domain/money';
import { formatPath, LANE_NAMES, t5Lane, type Lane } from '../domain/paths';
import { actionCost, type PlanAction } from '../domain/recipe';
import type { PriceTable } from '../domain/prices';
import type { SetupAnalysis } from '../domain/setup';
import type { SolveRequest, SolveResult } from '../solver/search';
import { cheapestOrder, type Route } from '../solver/routes';
import { familyState, type PlanPrefs } from '../app/schema';
import type { Done, SolverState } from '../app/solverClient';
import { paragonIcon, totemIcon, towerIcon, upgradeIcon } from './assets';
import { useServices, useSolverState, useStoreState, useValidity } from './context';
import { upgradeName } from './CrosspathEditor';
import { GameIcon } from './GameIcon';
import { Glyph } from './glyphs';
import { NumberField } from './NumberField';
import { DIFFICULTY_LABEL } from './TopBar';

const parseDegree = (s: string): Parsed => {
  const p = parseCount(s, 100);
  if (p.kind === 'ok' && p.value < 1) return { kind: 'error', message: 'Degrees run from 1 to 100' };
  if (p.kind === 'error' && /large/.test(p.message))
    return { kind: 'error', message: 'Degrees run from 1 to 100' };
  return p;
};

export function primaryRoute(o: Extract<SolveResult['outcome'], { kind: 'routes' }>, plan: PlanPrefs): Route {
  if (plan.towerCap !== null) {
    const within = o.frontier.filter((r) => r.newTowers <= plan.towerCap!).sort(cheapestOrder);
    if (within[0]) return within[0];
  }
  return plan.preference === 'easy' ? o.easy : o.cheapest;
}

interface Line {
  key: string;
  icon: string | null;
  fallback: string;
  what: string;
  kind: string;
  amount: string;
}

export function recipeLines(
  family: FamilyData,
  table: PriceTable,
  route: Route,
  setupTowers: { id: string; path: readonly number[] }[],
): Line[] {
  const lines: Line[] = [];
  route.recipe.actions.forEach((a: PlanAction, i) => {
    const cost = actionCost(table, a);
    const amount = cost.lo === cost.hi ? formatCash(cost.hi) : `${formatCash(cost.hi)}*`;
    if (a.kind === 'buy') {
      const lane = t5Lane(a.path);
      const name = upgradeName(family, a.path);
      lines.push({
        key: `b${i}`,
        icon: towerIcon(family.id, a.path),
        fallback: formatPath(a.path),
        what: `${a.count > 1 ? `${a.count} × ` : ''}${formatPath(a.path)} ${name}`,
        kind:
          a.role === 'required'
            ? `Required T5 (${LANE_NAMES[lane as Lane]})`
            : a.role === 'extraT5'
              ? 'Extra T5'
              : a.count > 1
                ? `New towers, ${formatCash(cost.hi / a.count)} each`
                : 'New tower',
        amount,
      });
    } else if (a.kind === 'upgrade') {
      const exists = setupTowers.some((t) => t.id === a.groupId);
      lines.push({
        key: `u${i}`,
        icon: towerIcon(family.id, a.to),
        fallback: formatPath(a.to),
        what: `Upgrade ${a.count > 1 ? `${a.count} × ` : ''}${formatPath(a.from)} → ${formatPath(a.to)}`,
        kind:
          a.role === 'required'
            ? 'Required T5, from a tower you own'
            : exists
              ? 'Towers you own'
              : 'Towers you own',
        amount,
      });
    } else if (a.kind === 'totems') {
      lines.push({
        key: `t${i}`,
        icon: totemIcon(),
        fallback: 'Totem',
        what: `${a.count} × Paragon Power Totem`,
        kind: "Geraldo's shop",
        amount,
      });
    } else if (a.kind === 'pops') {
      lines.push({
        key: `p${i}`,
        icon: null,
        fallback: '+',
        what: `Earn ${formatNumber(a.amount)} more pops`,
        kind: 'Before buying',
        amount: '',
      });
    } else if (a.kind === 'slider') {
      lines.push({
        key: `s${i}`,
        icon: null,
        fallback: '$',
        what: 'Cash slider',
        kind: 'Set when buying the Paragon',
        amount: formatCash(a.amount),
      });
    }
  });
  return lines;
}

function copyText(
  family: FamilyData,
  table: PriceTable,
  difficulty: string,
  route: Route,
  towers: { id: string; path: readonly number[] }[],
): string {
  const lines = recipeLines(family, table, route, towers).map(
    (l) => `- ${l.what}${l.amount ? `: ${l.amount}` : ''}`,
  );
  return [
    `${family.paragon}, Degree ${route.degree}${route.degreeHigh !== route.degree ? `-${route.degreeHigh}` : ''} (${difficulty})`,
    `Cash needed now: ${formatCash(route.cashHi)}`,
    ...lines,
    `- Paragon upgrade: ${formatCash(table.paragon)}`,
  ].join('\n');
}

function Recipe({ analysis, route }: { analysis: SetupAnalysis; route: Route }) {
  const { workspace } = useStoreState();
  const lines = recipeLines(analysis.family, analysis.table, route, familyState(workspace).setup.towers);
  const uncertain = route.cashLo !== route.cashHi;
  return (
    <>
      <ul className="recipe" aria-label="What to do">
        {lines.length === 0 && (
          <li className="recipe__row">
            <span />
            <div className="recipe__what">Nothing to add</div>
            <span className="recipe__amount muted">-</span>
          </li>
        )}
        {lines.map((l) => (
          <li key={l.key} className="recipe__row">
            {l.icon || l.fallback ? (
              <GameIcon src={l.icon} alt="" size={32} fallback={l.fallback} />
            ) : (
              <span />
            )}
            <div className="recipe__what">
              <div>{l.what}</div>
              <div className="recipe__kind">{l.kind}</div>
            </div>
            <span className="recipe__amount">{l.amount}</span>
          </li>
        ))}
        <li className="recipe__row">
          <GameIcon src={paragonIcon(analysis.family.id)} alt="" size={32} fallback="" />
          <div className="recipe__what">
            <div>{analysis.family.paragon}</div>
            <div className="recipe__kind">Paragon upgrade</div>
          </div>
          <span className="recipe__amount">{formatCash(analysis.table.paragon)}</span>
        </li>
      </ul>
      {uncertain && (
        <p className="field__hint">
          * Easy prices: up to {formatCash(route.cashHi - route.cashLo)} less in total if the game rounds
          down.
        </p>
      )}
    </>
  );
}

function Ladder({ routes, chosen, onPick }: { routes: Route[]; chosen: Route; onPick: (r: Route) => void }) {
  const easy = routes[0]!;
  let shown = routes;
  if (routes.length > 7) {
    const picks = new Set([0, routes.length - 1, routes.indexOf(chosen)]);
    for (let k = 1; k <= 4; k++) picks.add(Math.round((k * (routes.length - 1)) / 5));
    shown = routes.filter((_, i) => picks.has(i));
  }
  const pops = routes.some((r) => r.extraPops > 0);
  const totems = routes.some((r) => r.totems > 0);
  return (
    <details>
      <summary>Compare routes ({routes.length})</summary>
      <table className="table" style={{ marginTop: 'var(--space-2)' }}>
        <caption className="sr-only">Routes to the same degree: fewer new towers cost more cash</caption>
        <thead>
          <tr>
            <th scope="col">New towers</th>
            {pops && <th scope="col">Extra pops</th>}
            {totems && <th scope="col">Totems</th>}
            <th scope="col">Cash needed</th>
            <th scope="col">vs fewest</th>
            <th scope="col">
              <span className="sr-only">Choose</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.key} aria-selected={r.key === chosen.key}>
              <td>{r.newTowers}</td>
              {pops && <td>{r.extraPops ? formatShort(r.extraPops) : '0'}</td>}
              {totems && <td>{r.totems}</td>}
              <td>{formatCash(r.cashHi)}</td>
              <td>{r.cashHi === easy.cashHi ? '' : `-${formatCash(easy.cashHi - r.cashHi)}`}</td>
              <td>
                {r.key === chosen.key ? (
                  <span className="chip chip--info">Shown</span>
                ) : (
                  <button type="button" className="btn btn--small" onClick={() => onPick(r)}>
                    Use
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length < routes.length && (
        <p className="field__hint">
          Showing {shown.length} of {routes.length}. Set "Max new towers" under Limits for any other count.
        </p>
      )}
    </details>
  );
}

function RouteView({
  analysis,
  route,
  outcome,
  budget,
  target,
  stale,
}: {
  analysis: SetupAnalysis;
  route: Route;
  outcome: Extract<SolveResult['outcome'], { kind: 'routes' }>;
  budget: number | null;
  target: number | null;
  stale: boolean;
}) {
  const { store } = useServices();
  const { workspace } = useStoreState();
  const plan = familyState(workspace).plan;
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const places = route.recipe.actions.some(
    (a) => a.kind === 'buy' || a.kind === 'upgrade' || a.kind === 'totems',
  );
  const left = budget === null ? null : budget - route.cashHi;
  const goal =
    target !== null
      ? route.degree > target
        ? `Target ${target}, reached Degree ${route.degree}`
        : `Target ${target} reached`
      : budget !== null
        ? 'Highest within budget'
        : '';
  const other = route.key === outcome.easy.key ? outcome.cheapest : outcome.easy;
  const tradeoff =
    other.key === route.key
      ? null
      : other.cashHi < route.cashHi
        ? `Save ${formatCash(route.cashHi - other.cashHi)} with ${other.newTowers - route.newTowers} more new tower${other.newTowers - route.newTowers === 1 ? '' : 's'}`
        : `${other.newTowers === route.newTowers ? 'Same towers' : `${route.newTowers - other.newTowers} fewer new tower${route.newTowers - other.newTowers === 1 ? '' : 's'}`} for ${formatCash(other.cashHi - route.cashHi)} more`;
  const copy = async () => {
    const text = copyText(
      analysis.family,
      analysis.table,
      DIFFICULTY_LABEL[workspace.game.difficulty],
      route,
      familyState(workspace).setup.towers,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ok');
    } catch {
      setCopied('fail');
    }
    setTimeout(() => setCopied('idle'), 2500);
  };
  return (
    <div className="result__body">
      <div className="headline">
        <div>
          <div className="headline__degree">
            Degree {route.degree}
            {route.degreeHigh !== route.degree && (
              <span style={{ fontSize: 'var(--text-section)' }}>–{route.degreeHigh}</span>
            )}
          </div>
          <div className="headline__sub">{goal}</div>
        </div>
        <div className="headline__cash">
          <div className="headline__sub">Cash needed now</div>
          <div className="headline__cash-value">{formatCash(route.cashHi)}</div>
          {left !== null && <div className="headline__sub num">{formatCash(left)} left</div>}
        </div>
      </div>
      {tradeoff && (
        <p className="row" style={{ fontSize: 'var(--text-sm)', marginBottom: 'var(--space-2)' }}>
          {tradeoff}.
          <button
            type="button"
            className="linklike"
            onClick={() =>
              store.dispatch({
                type: 'setPlan',
                patch: { preference: other.key === outcome.easy.key ? 'easy' : 'cheapest', towerCap: null },
              })
            }
          >
            Show {other.key === outcome.easy.key ? 'easiest' : 'cheapest'}
          </button>
        </p>
      )}
      <Recipe analysis={analysis} route={route} />
      <div className="result__actions">
        {places && (
          <button
            type="button"
            className="btn btn--primary"
            disabled={stale}
            onClick={() => {
              store.dispatch(
                { type: 'applyRoute', recipe: route.recipe },
                { label: 'Added the planned towers to your setup' },
              );
            }}
          >
            <Glyph name="check" /> I placed these
          </button>
        )}
        <button type="button" className="btn" onClick={copy} disabled={stale}>
          <Glyph name="copy" />{' '}
          {copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Copy failed' : 'Copy recipe'}
        </button>
      </div>
      {outcome.frontier.length > 1 && (
        <div style={{ marginTop: 'var(--space-3)' }}>
          <Ladder
            routes={outcome.frontier}
            chosen={route}
            onPick={(r) =>
              store.dispatch(
                { type: 'setPlan', patch: { towerCap: r.newTowers } },
                { label: `Showing a route with ${r.newTowers} new towers` },
              )
            }
          />
        </div>
      )}
      {plan.towerCap !== null && (
        <p className="field__hint" style={{ marginTop: 'var(--space-2)' }}>
          Showing the cheapest route with at most {plan.towerCap} new towers.{' '}
          <button
            type="button"
            className="linklike"
            onClick={() => store.dispatch({ type: 'setPlan', patch: { towerCap: null } })}
          >
            Back to {plan.preference === 'easy' ? 'Easy' : 'Cheapest'}
          </button>
        </p>
      )}
    </div>
  );
}

function Outcome({ analysis, done, stale }: { analysis: SetupAnalysis; done: Done; stale: boolean }) {
  const { store } = useServices();
  const { workspace } = useStoreState();
  const plan = familyState(workspace).plan;
  const o = done.result.outcome;
  const budget = workspace.game.budget;
  switch (o.kind) {
    case 'routes':
      return (
        <RouteView
          analysis={analysis}
          route={primaryRoute(o, plan)}
          outcome={o}
          budget={budget}
          target={plan.target}
          stale={stale}
        />
      );
    case 'nothing-affordable':
      return (
        <div className="result__body stack">
          <p className="callout">
            Buying the Paragon needs <strong>{formatCash(o.needed)}</strong>
            {analysis.missing.length > 0 && ' including the missing T5s'}. You have {formatCash(budget ?? 0)},
            so you are <strong>{formatCash(o.needed - (budget ?? 0))}</strong> short.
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
              ? `Degree ${o.target} needs at least ${r.needed} new towers within this budget. Raise "Max new towers" under Limits.`
              : r.kind === 'banned'
                ? 'A required T5 is banned, so this Paragon cannot be created.'
                : 'No legal way to create this Paragon with the current setup.';
      return (
        <div className="result__body stack">
          <p className="callout">{why}</p>
          {o.closest && (
            <>
              <h3 className="field__label">Closest within budget: Degree {o.closest.degree}</h3>
              <RouteView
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
              />
            </>
          )}
        </div>
      );
    }
    case 'explore':
      return (
        <div className="result__body stack">
          <p style={{ fontSize: 'var(--text-sm)' }}>
            Enter your cash or a target degree for a full plan. Cost by degree from your current setup:
          </p>
          <table className="table">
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
              {o.rows.map((row) => (
                <tr key={row.degree}>
                  <td>{row.degree}</td>
                  {row.easy && row.cheapest ? (
                    <>
                      <td>
                        {formatCash(row.easy.cashHi)}
                        {row.easy.newTowers > 0 && <span className="muted"> · {row.easy.newTowers} new</span>}
                      </td>
                      <td>
                        {row.cheapest.cashHi === row.easy.cashHi ? '' : formatCash(row.cheapest.cashHi)}
                        {row.cheapest.cashHi !== row.easy.cashHi && (
                          <span className="muted"> · {row.cheapest.newTowers} new</span>
                        )}
                      </td>
                    </>
                  ) : (
                    <td colSpan={2} style={{ textAlign: 'left', color: 'var(--muted)' }}>
                      {row.popsNeeded !== null
                        ? `Needs ${formatShort(row.popsNeeded)} more pops`
                        : 'Not reachable'}
                    </td>
                  )}
                  <td>
                    <button
                      type="button"
                      className="btn btn--small"
                      aria-label={`Set target to Degree ${row.degree}`}
                      onClick={() => store.dispatch({ type: 'setPlan', patch: { target: row.degree } })}
                    >
                      Target
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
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
  return (
    <details>
      <summary>Limits</summary>
      <div className="stack" style={{ marginTop: 'var(--space-2)' }}>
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
            hint="Only if you will wait before buying"
          />
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="field__label">Banned upgrades (events)</legend>
          <div className="xpath__lanes" style={{ marginTop: 'var(--space-1)' }}>
            {([0, 1, 2] as Lane[]).map((lane) => (
              <div key={lane} style={{ display: 'contents' }}>
                <span className="xpath__lane-label">{LANE_NAMES[lane]}</span>
                {[1, 2, 3, 4, 5].map((tier) => {
                  const k = `${lane}-${tier}`;
                  const banned = plan.bans.includes(k);
                  const u = f.upgrades[lane]![tier - 1]!;
                  return (
                    <button
                      key={k}
                      type="button"
                      className="tier"
                      data-banned={banned}
                      aria-pressed={!banned}
                      aria-label={`${u.name}: ${banned ? 'banned' : 'allowed'}`}
                      title={u.name}
                      onClick={() => toggleBan(k)}
                    >
                      <span className="tier__n" aria-hidden="true">
                        {tier}
                      </span>
                      <GameIcon
                        src={upgradeIcon(f.id, lane, tier)}
                        alt=""
                        size={30}
                        fallback={u.name.split(' ')[0]}
                      />
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <span className="field__hint">Tap to ban. Plans never use a banned upgrade.</span>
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
  const { store, solver } = useServices();
  const { workspace } = useStoreState();
  const solverState = useSolverState();
  const { invalid } = useValidity();
  const plan = familyState(workspace).plan;
  const g = workspace.game;
  const setPlan = (patch: Partial<PlanPrefs>, key?: string) =>
    store.dispatch({ type: 'setPlan', patch }, { coalesce: key });
  const [firstInvalid] = invalid.values();
  const blocking = analysis.issues.find((i) => i.severity === 'error');

  const view = viewFor(solverState, currentKey);
  return (
    <section className="plan stack" id="plan" aria-labelledby="plan-title">
      <h2 id="plan-title" className="section-title">
        Plan
      </h2>
      <div className="grid-2">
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
          placeholder={g.budget !== null ? 'Highest you can afford' : 'Not set'}
        />
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="segmented" role="group" aria-label="Route preference">
          <button
            type="button"
            aria-pressed={plan.towerCap === null && plan.preference === 'easy'}
            onClick={() => setPlan({ preference: 'easy', towerCap: null })}
          >
            Easy
          </button>
          <button
            type="button"
            aria-pressed={plan.towerCap === null && plan.preference === 'cheapest'}
            onClick={() => setPlan({ preference: 'cheapest', towerCap: null })}
          >
            Cheapest
          </button>
          {plan.towerCap !== null && (
            <button type="button" aria-pressed="true">
              ≤ {plan.towerCap} towers
            </button>
          )}
        </div>
      </div>
      <p className="assumptions">{assumptions(plan, analysis, g.coop).join(' · ')}</p>
      <Limits analysis={analysis} />

      <div className="result" id="plan-result" aria-busy={view.kind === 'pending'} aria-live="off">
        <div className="result__status">
          {firstInvalid ? (
            <span className="chip chip--error">Fix {firstInvalid} to see a plan</span>
          ) : blocking ? (
            <span className="chip chip--error">Fix your setup to see a plan</span>
          ) : view.kind === 'pending' ? (
            <span className="chip chip--info">Updating</span>
          ) : view.kind === 'error' ? (
            <>
              <span className="chip chip--error">{view.message}</span>
              <button
                type="button"
                className="btn btn--small"
                onClick={() => solver.request(currentKey, request, true)}
              >
                Retry
              </button>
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
        {firstInvalid || blocking ? null : view.kind === 'done' ||
          (view.kind === 'pending' && view.previous) ? (
          <Outcome
            analysis={analysis}
            done={view.kind === 'done' ? view.done : view.previous!}
            stale={view.kind !== 'done'}
          />
        ) : view.kind === 'pending' ? (
          <p className="muted">Working out routes…</p>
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
