import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Parsed } from '../domain/money';
import { Btn } from './Btn';
import { useValidity } from './context';

interface Props {
  label: string;
  value: number | null;
  onCommit: (v: number | null) => void;
  parse: (s: string) => Parsed;
  format: (n: number) => string;
  placeholder?: string;
  hint?: ReactNode;
  /** A value the field accepts as a shortcut, e.g. the useful maximum. */
  action?: { label: string; value: number };
  /** Unit shown inside the well, after the value (e.g. "pops"). */
  unit?: string;
  /** Tactile minus/plus around the well. `start` is used when the field is blank. */
  stepper?: { min: number; max: number; start: () => number };
  inputMode?: 'numeric' | 'decimal';
  /** Stable id for the invalid-field registry; defaults to the label. */
  name?: string;
  hideLabel?: boolean;
}

/**
 * Draft text is kept separate from the committed number. Valid text commits as you type
 * (no reformatting, so the caret never jumps); blur or Enter formats; Escape restores.
 */
export function NumberField({
  label,
  value,
  onCommit,
  parse,
  format,
  placeholder,
  hint,
  action,
  unit,
  stepper,
  inputMode = 'decimal',
  name,
  hideLabel,
}: Props) {
  const id = useId();
  const key = name ?? label;
  const { report } = useValidity();
  const shown = value === null ? '' : format(value);
  const [draft, setDraft] = useState<string | null>(null);
  const [showError, setShowError] = useState(false);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const text = draft ?? shown;
  const parsed = draft === null ? null : parse(draft);
  const error = parsed?.kind === 'error' ? parsed.message : null;

  useEffect(() => {
    report(key, label, !error);
    return () => report(key, label, true);
  }, [error, key, label, report]);
  useEffect(() => () => void (idle.current && clearTimeout(idle.current)), []);
  // An outside change (undo, reset, Max, a stepper) replaces any draft that no longer matches.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (draft !== null) {
      const p = parse(draft);
      const draftValue = p.kind === 'ok' ? p.value : p.kind === 'empty' ? null : undefined;
      if (draftValue !== value) {
        setDraft(null);
        setShowError(false);
      }
    }
  }

  const change = (s: string) => {
    setDraft(s);
    setShowError(false);
    if (idle.current) clearTimeout(idle.current);
    const p = parse(s);
    if (p.kind === 'ok' && p.value !== value) onCommit(p.value);
    else if (p.kind === 'empty' && value !== null) onCommit(null);
    else if (p.kind === 'error') idle.current = setTimeout(() => setShowError(true), 900);
  };
  const settle = () => {
    if (draft === null) return;
    const p = parse(draft);
    if (p.kind === 'error') {
      setShowError(true);
      return;
    }
    setDraft(null);
  };
  const restore = () => {
    setDraft(null);
    setShowError(false);
  };
  const step = (by: -1 | 1) => {
    if (!stepper) return;
    const base = value ?? stepper.start();
    const next = value === null ? base : Math.min(stepper.max, Math.max(stepper.min, base + by));
    setDraft(null);
    setShowError(false);
    if (next !== value) onCommit(next);
  };
  const invalid = !!error && showError;

  return (
    <div className="field">
      <label className={hideLabel ? 'sr-only' : 'field__label'} htmlFor={id}>
        {label}
      </label>
      <div className="field__control">
        {stepper && (
          <Btn
            iconOnly
            icon="minus"
            aria-label={`Lower ${label.toLowerCase()}`}
            disabled={value !== null && value <= stepper.min}
            onClick={() => step(-1)}
          />
        )}
        <div className="field__well" data-invalid={invalid || undefined}>
          <input
            id={id}
            className="field__input"
            inputMode={inputMode}
            autoComplete="off"
            spellCheck={false}
            value={text}
            placeholder={placeholder}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${id}-msg`}
            onChange={(e) => change(e.target.value)}
            onBlur={settle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') settle();
              if (e.key === 'Escape' && draft !== null) {
                e.preventDefault();
                restore();
              }
              if (stepper && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !error) {
                e.preventDefault();
                step(e.key === 'ArrowUp' ? 1 : -1);
              }
            }}
          />
          {unit && (
            <span className="field__unit" aria-hidden="true">
              {unit}
            </span>
          )}
          {action && (
            <Btn
              size="sm"
              className="field__action"
              onClick={() => {
                setDraft(null);
                onCommit(action.value);
              }}
            >
              {action.label}
            </Btn>
          )}
        </div>
        {stepper && (
          <Btn
            iconOnly
            icon="plus"
            aria-label={`Raise ${label.toLowerCase()}`}
            disabled={value !== null && value >= stepper.max}
            onClick={() => step(1)}
          />
        )}
      </div>
      <div id={`${id}-msg`} className="field__msg" aria-live="polite">
        {invalid ? (
          <span className="field__error">{error}</span>
        ) : hint ? (
          <span className="field__hint">{hint}</span>
        ) : null}
      </div>
    </div>
  );
}
