import { useEffect, useMemo, useRef, useState } from 'react';
import { formatCash } from '../domain/money';
import { derive } from '../app/request';
import { familyState } from '../app/schema';
import type { LoadNotice } from '../app/persistence';
import { useServices, useSolverState, useStoreState, useValidity } from './context';
import { primaryRoute } from './PlanPanel';
import { PlanPanel } from './PlanPanel';
import { SetupPanel } from './SetupPanel';
import { TopBar } from './TopBar';
import { iconCount } from './assets';
import { Btn } from './Btn';
import { Glyph } from './glyphs';

/** Null: nothing the player needs to know (a migration keeps its backup silently). */
const NOTICE_TEXT: Record<LoadNotice['kind'], string | null> = {
  corrupt:
    'Your saved setup couldn’t be read, so a fresh one was started. A backup is under Download saved data in the menu.',
  future: 'Your saved setup is from a newer version. It’s left as is, and changes here won’t be saved.',
  unavailable: 'This browser blocks saving. Changes last until you close the tab.',
  migrated: null,
  'profile-changed': 'Game data was updated, so numbers may differ from your last visit.',
};

export function App({ notice, saveFailed }: { notice: LoadNotice | null; saveFailed: boolean }) {
  const { profile, store, solver } = useServices();
  const { workspace, lastLabel, labelSeq } = useStoreState();
  const solverState = useSolverState();
  const { invalid } = useValidity();
  const derived = useMemo(() => derive(profile, workspace), [profile, workspace]);
  const blocked = invalid.size > 0;
  const key = blocked ? null : derived.key;
  const [dismissed, setDismissed] = useState(false);
  const noticeText = notice && !dismissed ? NOTICE_TEXT[notice.kind] : null;
  const [hiddenSeq, setHiddenSeq] = useState(0);
  const toast = lastLabel && labelSeq !== hiddenSeq ? lastLabel : null;
  const [announce, setAnnounce] = useState('');

  // The pre-paint script hides the prerendered default for a returning visitor; their setup is now on screen.
  useEffect(() => document.documentElement.removeAttribute('data-restoring'), []);

  // Search whenever the snapshot changes; invalid drafts clear results instead of showing stale ones.
  useEffect(() => {
    solver.request(key, blocked ? null : derived.request);
  }, [key, blocked, derived.request, solver]);

  // Announce settled results, not every keystroke.
  useEffect(() => {
    if (solverState.status !== 'done' || solverState.key !== key) return;
    const o = solverState.result.outcome;
    const t = setTimeout(() => {
      if (o.kind === 'routes') {
        const r = primaryRoute(o, familyState(workspace).plan);
        setAnnounce(`Plan: Degree ${r.degree}, ${formatCash(r.cashHi)} needed now.`);
      } else if (o.kind === 'unreachable')
        setAnnounce(`Degree ${o.target} is not reachable with these limits.`);
      else if (o.kind === 'nothing-affordable') setAnnounce('Not enough cash to buy the Paragon yet.');
      else setAnnounce('Showing starting points by degree.');
    }, 600);
    return () => clearTimeout(t);
  }, [solverState, key, workspace]);

  // Undo / redo from the keyboard, outside text inputs.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, select, textarea, [contenteditable]')) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        store.undo();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        store.redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setHiddenSeq(labelSeq), 6000);
    return () => clearTimeout(t);
  }, [toast, labelSeq]);

  return (
    <>
      <a className="skip" href="#plan">
        Skip to plan
      </a>
      <TopBar />
      {(noticeText || saveFailed) && (
        <div className="notices">
          {noticeText && (
            <div className="notice" role="status">
              <Glyph name="info" />
              <span>{noticeText}</span>
              <Btn size="sm" onClick={() => setDismissed(true)}>
                OK
              </Btn>
            </div>
          )}
          {saveFailed && (
            <div className="notice notice--caution" role="status">
              <Glyph name="alert" />
              <span>Saving failed. Changes stay in this tab only.</span>
            </div>
          )}
        </div>
      )}
      <main className="workspace">
        <SetupPanel analysis={derived.analysis} />
        <PlanPanel analysis={derived.analysis} currentKey={key} request={derived.request} />
      </main>
      <Footer />
      <MobileBar currentKey={key} />
      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <Btn
            size="sm"
            variant="accent"
            icon="undo"
            onClick={() => {
              store.undo();
              setHiddenSeq(labelSeq);
            }}
          >
            Undo
          </Btn>
        </div>
      )}
      <div className="sr-only" aria-live="polite" role="status">
        {announce}
      </div>
    </>
  );
}

function MobileBar({ currentKey }: { currentKey: string | null }) {
  const { workspace } = useStoreState();
  const s = useSolverState();
  const [visible, setVisible] = useState(true);
  const [typing, setTyping] = useState(false);
  const observed = useRef(false);
  useEffect(() => {
    const target = document.getElementById('plan-result');
    if (!target || observed.current || typeof IntersectionObserver === 'undefined') return;
    observed.current = true;
    const io = new IntersectionObserver(([e]) => setVisible(!e!.isIntersecting), { threshold: 0.1 });
    io.observe(target);
    const onFocus = (e: FocusEvent) =>
      setTyping((e.target as HTMLElement).matches('input, select, textarea'));
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', () => setTyping(false));
    return () => {
      io.disconnect();
      document.removeEventListener('focusin', onFocus);
    };
  }, []);
  let text = 'Plan';
  if (s.status === 'done' && s.key === currentKey) {
    const o = s.result.outcome;
    if (o.kind === 'routes') {
      const r = primaryRoute(o, familyState(workspace).plan);
      text = `Degree ${r.degree} · ${formatCash(r.cashHi)}`;
    } else if (o.kind === 'unreachable') text = `Degree ${o.target} not reachable`;
    else if (o.kind === 'nothing-affordable') text = 'Not enough cash yet';
    else text = 'Pick a degree';
  } else if (s.status === 'pending') text = 'Updating';
  return (
    <div className="mobile-bar" hidden={!visible || typing}>
      <span className="mobile-bar__text num">{text}</span>
      <Btn
        variant="primary"
        icon="arrow"
        onClick={() =>
          document.getElementById('plan-result')?.scrollIntoView({
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
            block: 'start',
          })
        }
      >
        View plan
      </Btn>
    </div>
  );
}

function Footer() {
  const { profile } = useServices();
  return (
    <footer className="footer">
      <p className="footer__brand">Paragon Planner v1.2</p>
      <p>
        Rules and prices: {profile.label} (
        <a
          href={`https://github.com/${profile.source.repo}/tree/${profile.source.commit}`}
          target="_blank"
          rel="noreferrer"
        >
          game data {profile.source.commit.slice(0, 7)}
        </a>
        ), checked {profile.checked}. Degrees use v57 power rules. A range marks mechanics not yet verified in
        game.
      </p>
      <p>
        Unofficial fan tool, not affiliated with or endorsed by Ninja Kiwi. Bloons TD 6 artwork and names ©
        Ninja Kiwi
        {iconCount() > 0 ? ', icons via the Bloons Wiki' : ''}. Nothing you enter leaves this browser.
      </p>
    </footer>
  );
}
