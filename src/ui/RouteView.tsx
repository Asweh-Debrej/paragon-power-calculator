import { useMemo, useState, type ReactNode } from 'react';
import type { FamilyData } from '../data/profile';
import { formatCash, formatNumber, formatShort } from '../domain/money';
import { clickTier, formatPath, pathKey, type Path } from '../domain/paths';
import { towerCost, type PriceTable } from '../domain/prices';
import {
  actionCost,
  compensateSlider,
  type Compensation,
  type PlanAction,
  type Recipe,
} from '../domain/recipe';
import type { SetupAnalysis, TowerGroup } from '../domain/setup';
import type { SolveOutcome, SolveRequest } from '../solver/search';
import type { Route } from '../solver/routes';
import { editRecipe, lineLimits, sameLines, sliderOf, type LineEdit } from '../app/draft';
import { familyState } from '../app/schema';
import { paragonIcon, totemIcon, towerIcon } from './assets';
import { Btn } from './Btn';
import { useServices, useStoreState } from './context';
import { LaneGrid, Pips, upgradeName } from './CrosspathEditor';
import { GameIcon } from './GameIcon';
import { Glyph } from './glyphs';
import { Stepper } from './Stepper';
import { DIFFICULTY_LABEL } from './TopBar';

type Routes = Extract<SolveOutcome, { kind: 'routes' }>;

/** What one recipe line says, for the list and for the copied text. */
function describe(
  family: FamilyData,
  table: PriceTable,
  a: PlanAction,
): {
  title: string;
  /** Title split so crosspaths never break across lines: prefix, path (kept whole), name. */
  parts: [string, string, string];
  kind: string;
  icon: string | null;
  amount: string;
  path?: Path;
} {
  const cost = actionCost(table, a);
  const amount = cost.lo === cost.hi ? formatCash(cost.hi) : `${formatCash(cost.hi)}*`;
  switch (a.kind) {
    case 'buy': {
      return {
        title: `${formatPath(a.path)} ${upgradeName(family, a.path)}`,
        parts: ['', formatPath(a.path), ` ${upgradeName(family, a.path)}`],
        kind:
          a.role === 'required'
            ? 'Required T5'
            : a.role === 'extraT5'
              ? 'Extra T5'
              : a.count > 1
                ? `${formatCash(cost.hi / a.count)} each`
                : '',
        icon: towerIcon(family.id, a.path),
        amount,
        path: a.path,
      };
    }
    case 'upgrade':
      return {
        title: `Upgrade ${formatPath(a.from)} → ${formatPath(a.to)}`,
        parts: ['Upgrade ', `${formatPath(a.from)} → ${formatPath(a.to)}`, ''],
        kind:
          a.role === 'required' ? 'Required T5' : a.count > 1 ? `${formatCash(cost.hi / a.count)} each` : '',
        icon: towerIcon(family.id, a.to),
        amount,
        path: a.to,
      };
    case 'totems':
      return {
        title: 'Paragon Power Totem',
        parts: ['Paragon Power Totem', '', ''],
        kind: a.count > 1 ? `Geraldo’s shop, ${formatCash(cost.hi / a.count)} each` : 'Geraldo’s shop',
        icon: totemIcon(),
        amount,
      };
    case 'pops':
      return {
        title: `Earn ${formatNumber(a.amount)} more pops`,
        parts: [`Earn ${formatNumber(a.amount)} more pops`, '', ''],
        kind: 'Before you buy',
        icon: null,
        amount: '',
      };
    case 'slider':
      return {
        title: 'Cash slider',
        parts: ['Cash slider', '', ''],
        kind: '',
        icon: null,
        amount: formatCash(a.amount),
      };
  }
}

const countOf = (a: PlanAction) =>
  a.kind === 'buy' || a.kind === 'upgrade' || a.kind === 'totems' ? a.count : 1;

function copyText(
  family: FamilyData,
  table: PriceTable,
  difficulty: string,
  recipe: Recipe,
  degree: number,
  degreeHigh: number,
  cash: number,
): string {
  const lines = recipe.actions.map((a) => {
    const d = describe(family, table, a);
    const n = countOf(a);
    return `- ${n > 1 ? `${n} x ` : ''}${d.title}${d.amount ? `: ${d.amount}` : ''}`;
  });
  return [
    `${family.paragon}, Degree ${degree}${degreeHigh !== degree ? `-${degreeHigh}` : ''} (${difficulty})`,
    `Cash needed now: ${formatCash(cash)}`,
    ...lines,
    `- Paragon upgrade: ${formatCash(table.paragon)}`,
  ].join('\n');
}

const PROBLEM_TEXT: Record<string, string> = {
  'too many new towers': 'More new towers than your limit',
  'totems not available': 'More totems than you can buy',
  'banned upgrade': 'Uses a banned upgrade',
  'needs more pops than allowed': 'Needs more pops than allowed',
  'illegal path': 'Not a legal crosspath',
  'illegal upgrade': 'Not a legal upgrade',
};

/** Short, specific reasons an edited recipe cannot be recorded as it stands. */
function problemsOf(c: Compensation, goal: number, budget: number | null): string[] {
  const out = new Set<string>();
  const degree = c.check.range.low.degree;
  for (const p of c.check.problems) {
    if (p === 'target not reached') {
      out.add(
        c.cashShort > 0
          ? `Reaches Degree ${degree}, not ${goal}: ${formatCash(c.cashShort)} more cash would keep it`
          : `Reaches Degree ${degree}, not ${goal}: ${formatNumber(c.powerShort)} power short, even with the slider maxed`,
      );
    } else if (p === 'over budget' && budget !== null) {
      out.add(`Costs ${formatCash(c.check.cost.total.hi - budget)} more than your cash`);
    } else if (p !== 'bad count' && p !== 'missing required T5') out.add(PROBLEM_TEXT[p] ?? p);
  }
  return [...out];
}

/** Inline path change for a sacrifice line: ordinary tiers only, banned tiers locked. */
function PathEdit({
  family,
  table,
  initial,
  bans,
  onApply,
  onCancel,
}: {
  family: FamilyData;
  table: PriceTable;
  initial: Path;
  bans: ReadonlySet<string>;
  onApply: (p: Path) => void;
  onCancel: () => void;
}) {
  const [path, setPath] = useState<Path>(initial);
  return (
    <div className="step-edit" role="group" aria-label={`Change path of ${formatPath(initial)}`}>
      <div className="step-edit__head">
        <GameIcon src={towerIcon(family.id, path)} alt="" size={40} fallback={family.tower} />
        <span className="step-edit__path num" aria-live="polite">
          {formatPath(path)}
        </span>
        <span className="muted">{upgradeName(family, path)}</span>
        <span className="step-edit__price num">{formatCash(towerCost(table, path).hi)} each</span>
      </div>
      <LaneGrid
        family={family}
        table={table}
        path={path}
        maxTier={4}
        bans={bans}
        onTap={(lane, tier) => setPath(clickTier(path, lane, tier).path)}
      />
      <div className="step-edit__actions">
        <Btn variant="primary" size="sm" icon="check" onClick={() => onApply(path)}>
          Use {formatPath(path)}
        </Btn>
        <Btn size="sm" onClick={onCancel}>
          Cancel
        </Btn>
      </div>
    </div>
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
  const maxSave = Math.max(1, ...routes.map((r) => easy.cashHi - r.cashHi));
  const pops = routes.some((r) => r.extraPops > 0);
  const totems = routes.some((r) => r.totems > 0);
  return (
    <details className="disclosure">
      <summary>Compare routes ({routes.length})</summary>
      <ul className="ladder" aria-label="Routes to the same degree: fewer new towers cost more cash">
        {shown.map((r) => {
          const save = easy.cashHi - r.cashHi;
          const current = r.key === chosen.key;
          return (
            <li key={r.key} className="ladder__row" aria-current={current || undefined}>
              <span className="ladder__towers num">
                <strong>{r.newTowers}</strong> new
                {pops && r.extraPops > 0 && <span className="muted"> · {formatShort(r.extraPops)} pops</span>}
                {totems && r.totems > 0 && <span className="muted"> · {r.totems} totems</span>}
              </span>
              <span className="ladder__cash num">{formatCash(r.cashHi)}</span>
              <span className="ladder__save num">
                <span className="ladder__bar" aria-hidden="true">
                  <span style={{ width: `${(save / maxSave) * 100}%` }} />
                </span>
                {save > 0 ? `−${formatCash(save)}` : <span className="muted">Fewest towers</span>}
              </span>
              {current ? (
                <span className="ladder__current">
                  <Glyph name="check" /> Current
                </span>
              ) : (
                <Btn
                  size="sm"
                  aria-label={`Use the route with ${r.newTowers} new towers`}
                  onClick={() => onPick(r)}
                >
                  Use
                </Btn>
              )}
            </li>
          );
        })}
      </ul>
      {shown.length < routes.length && (
        <p className="field__hint ladder__more">
          Showing {shown.length} of {routes.length}. For another count, set Max new towers under Limits.
        </p>
      )}
    </details>
  );
}

/** Recipe phases, in the order a player does them. */
type Phase = 'upgrade' | 'place' | 'paragon';
const PHASES: { id: Phase; title: string }[] = [
  { id: 'upgrade', title: 'Upgrade towers you own' },
  { id: 'place', title: 'Place new towers' },
  { id: 'paragon', title: 'Buy the Paragon' },
];
const phaseOf = (a: PlanAction): Phase =>
  a.kind === 'upgrade' ? 'upgrade' : a.kind === 'buy' || a.kind === 'totems' ? 'place' : 'paragon';

export function RouteView({
  analysis,
  route,
  outcome,
  budget,
  target,
  stale,
  request,
  choices,
}: {
  analysis: SetupAnalysis;
  route: Route;
  outcome: Routes;
  budget: number | null;
  target: number | null;
  stale: boolean;
  request: SolveRequest | null;
  /** The route choice, shown under the headline while the plan is not being edited. */
  choices?: ReactNode;
}) {
  const { profile, store } = useServices();
  const { workspace } = useStoreState();
  const plan = familyState(workspace).plan;
  const setupTowers: TowerGroup[] = request?.setup.towers ?? familyState(workspace).setup.towers;
  const family = analysis.family;
  const table = analysis.table;
  const goal = target ?? route.degree;
  const bans = useMemo(() => new Set(plan.bans), [plan.bans]);

  // Edits to this recipe stay local until recorded. The stack gives undo; empty means the recommendation.
  const [history, setHistory] = useState<Recipe[]>([]);
  const [pathAt, setPathAt] = useState<number | null>(null);
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const draft = history.at(-1) ?? null;
  const edited = draft !== null && !sameLines(draft, route.recipe);

  const comp = useMemo(() => {
    if (!edited || !request) return null;
    try {
      return compensateSlider(
        profile,
        request.familyId,
        request.setup,
        request.game,
        draft,
        {
          extraPops: request.limits.extraPops,
          maxNewTowers: request.limits.maxNewTowers,
          bans: request.limits.bans,
        },
        goal,
      );
    } catch {
      return null;
    }
  }, [edited, draft, request, profile, goal]);

  const recipe = comp?.recipe ?? route.recipe;
  const degree = comp ? comp.check.range.low.degree : route.degree;
  const degreeHigh = comp ? comp.check.range.high.degree : route.degreeHigh;
  const cash = comp ? comp.check.cost.total.hi : route.cashHi;
  const cashLo = comp ? comp.check.cost.total.lo : route.cashLo;
  const problems = comp ? problemsOf(comp, goal, budget) : [];
  const left = budget === null ? null : budget - cash;
  const canEdit = !stale && request !== null;
  const edit = (e: LineEdit) => {
    setPathAt(null);
    setHistory((h) => {
      const next = editRecipe(h.at(-1) ?? route.recipe, e);
      return sameLines(next, route.recipe) ? [] : [...h, next];
    });
  };
  const places = recipe.actions.some((a) => a.kind === 'buy' || a.kind === 'upgrade' || a.kind === 'totems');

  // Only say what the big number does not: why this degree, or that it misses or passes the target.
  const goalText =
    target !== null
      ? degree > target
        ? `Above target ${target}`
        : degree < target
          ? `Target ${target} not reached`
          : null
      : budget !== null
        ? 'Best you can afford'
        : null;

  const copy = async () => {
    const text = copyText(
      family,
      table,
      DIFFICULTY_LABEL[workspace.game.difficulty],
      recipe,
      degree,
      degreeHigh,
      cash,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ok');
    } catch {
      setCopied('fail');
    }
    setTimeout(() => setCopied('idle'), 2500);
  };

  // Line indexes count actions without the slider, matching editRecipe.
  let index = -1;
  const rows = recipe.actions.map((a) => {
    if (a.kind !== 'slider') index++;
    return { a, i: a.kind === 'slider' ? -1 : index };
  });
  const sliderBefore = sliderOf(route.recipe);
  const sliderNow = sliderOf(recipe);
  const cashDelta = cash - route.cashHi;

  const step = ({ a, i }: (typeof rows)[number]) => {
    const d = describe(family, table, a);
    const limits = a.kind === 'slider' ? null : lineLimits(a, setupTowers, workspace.game.totemStock);
    const n = countOf(a);
    const editable = canEdit && limits !== null;
    const kind = a.kind === 'slider' ? (edited && sliderNow !== sliderBefore ? 'Adjusted' : '') : d.kind;
    const pips = d.path && a.kind === 'buy';
    return (
      <li key={`${a.kind}${i}`} className="step" data-kind={a.kind}>
        <span className="step__art">
          {d.icon ? (
            <GameIcon src={d.icon} alt="" size={40} fallback={family.tower} />
          ) : (
            <span className="step__glyph" aria-hidden="true">
              <Glyph name={a.kind === 'slider' ? 'wallet' : 'spark'} />
            </span>
          )}
        </span>
        <div className="step__what">
          <div className="step__title">
            {!editable && n > 1 && <span className="step__times num">{n} × </span>}
            {a.kind === 'upgrade' ? '' : d.parts[0]}
            {d.parts[1] && <span className="nowrap num">{d.parts[1]}</span>}
            {d.parts[2]}
          </div>
          {(pips || kind) && (
            <div className="step__kind">
              {pips && <Pips path={d.path!} />}
              {kind}
            </div>
          )}
        </div>
        {editable && limits && (a.kind === 'buy' || a.kind === 'upgrade' || a.kind === 'totems') ? (
          <div className="step__qty">
            <Stepper
              size="sm"
              track={false}
              value={n}
              min={limits.min}
              max={limits.max ?? 10_000}
              label={d.title}
              onChange={(count) => edit({ kind: 'count', index: i, count })}
            />
          </div>
        ) : (
          <span className="step__qty" />
        )}
        <span className="step__amount num">{d.amount}</span>
        <span className="step__tools">
          {editable && limits?.path && (
            <Btn
              variant="quiet"
              size="sm"
              iconOnly
              icon="edit"
              aria-label={`Change path of ${d.title}`}
              aria-expanded={pathAt === i}
              onClick={() => setPathAt(pathAt === i ? null : i)}
            />
          )}
          {editable && limits?.removable && (
            <Btn
              variant="quiet"
              size="sm"
              iconOnly
              icon="close"
              aria-label={`Drop ${d.title} from the plan`}
              onClick={() => edit({ kind: 'remove', index: i })}
            />
          )}
        </span>
        {pathAt === i && d.path && (
          <PathEdit
            key={pathKey(d.path)}
            family={family}
            table={table}
            initial={d.path}
            bans={bans}
            onApply={(path) => edit({ kind: 'path', index: i, path })}
            onCancel={() => setPathAt(null)}
          />
        )}
      </li>
    );
  };

  return (
    <div className="result__body">
      <div className="headline" data-edited={edited || undefined}>
        <span className="headline__emblem" aria-hidden="true">
          <GameIcon src={paragonIcon(family.id)} alt="" size={58} fallback="" />
        </span>
        <div className="headline__main">
          {(edited || goalText) && (
            <div className="headline__eyebrow" data-miss={(target !== null && degree < target) || undefined}>
              {edited && <span className="chip chip--info">Preview</span>} {goalText}
            </div>
          )}
          <div className="headline__degree">
            Degree {degree}
            {degreeHigh !== degree && <span className="headline__range">–{degreeHigh}</span>}
          </div>
        </div>
        <div className="headline__cash">
          <div className="headline__eyebrow">Cash needed</div>
          <div className="headline__cash-value num">{formatCash(cash)}</div>
          {left !== null && (
            <div className="headline__sub num" data-short={left < 0 || undefined}>
              {left < 0 ? `${formatCash(-left)} short` : `${formatCash(left)} left`}
            </div>
          )}
        </div>
      </div>

      {!edited && choices}

      {edited && (
        <div className={`draft${problems.length ? ' draft--bad' : ''}`} role="status">
          <Glyph name={problems.length ? 'alert' : 'info'} />
          <div className="draft__text">
            {problems.length ? (
              problems.map((p) => <p key={p}>{p}</p>)
            ) : (
              <p>
                {degree > goal ? `Reaches Degree ${degree}` : `Degree ${goal} kept`}
                {sliderNow !== sliderBefore &&
                  `, slider ${formatCash(sliderBefore)} → ${formatCash(sliderNow)}`}
                .{' '}
                {cashDelta === 0
                  ? 'Same cost as the plan.'
                  : `${formatCash(Math.abs(cashDelta))} ${cashDelta > 0 ? 'more' : 'less'} than the plan.`}
              </p>
            )}
            {comp?.check.problems.includes('target not reached') && (
              <Btn
                size="sm"
                variant="quiet"
                icon="target"
                onClick={() => store.dispatch({ type: 'setPlan', patch: { target: degree } })}
              >
                Target Degree {degree} instead
              </Btn>
            )}
          </div>
          <div className="draft__actions">
            <Btn size="sm" icon="undo" onClick={() => setHistory((h) => h.slice(0, -1))}>
              Undo edit
            </Btn>
            <Btn size="sm" icon="restore" onClick={() => setHistory([])}>
              Restore plan
            </Btn>
          </div>
        </div>
      )}

      <ol className="recipe" aria-label="What to do">
        {PHASES.map((phase) => {
          const lines = rows.filter((r) => phaseOf(r.a) === phase.id);
          if (phase.id !== 'paragon' && lines.length === 0) return null;
          return (
            <li key={phase.id} className="recipe__phase">
              <h3 className="recipe__label">{phase.title}</h3>
              <ol className="recipe__steps">
                {lines.map(step)}
                {phase.id === 'paragon' && (
                  <li className="step step--paragon">
                    <span className="step__art">
                      <GameIcon src={paragonIcon(family.id)} alt="" size={40} fallback="" />
                    </span>
                    <div className="step__what">
                      <div className="step__title">{family.paragon}</div>
                    </div>
                    <span className="step__qty" />
                    <span className="step__amount num">{formatCash(table.paragon)}</span>
                    <span className="step__tools" />
                  </li>
                )}
              </ol>
            </li>
          );
        })}
      </ol>
      {cashLo !== cash && (
        <p className="field__hint">
          * Easy prices: up to {formatCash(cash - cashLo)} less in total if the game rounds down.
        </p>
      )}

      <div className="result__actions">
        {places && (
          <Btn
            variant="primary"
            size="lg"
            icon="check"
            disabled={stale || problems.length > 0}
            onClick={() => {
              store.dispatch(
                { type: 'applyRoute', recipe },
                { label: 'Added the planned towers to your setup' },
              );
              setHistory([]);
            }}
          >
            I placed these
          </Btn>
        )}
        <Btn icon="copy" onClick={copy} disabled={stale}>
          {copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Copy failed' : 'Copy recipe'}
        </Btn>
      </div>
      {outcome.frontier.length > 1 && !edited && (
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
      )}
    </div>
  );
}
