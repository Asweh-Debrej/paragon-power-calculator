import { useEffect, useId, useState } from 'react';
import { parseCount } from '../domain/money';
import { Btn } from './Btn';
import { useValidity } from './context';

/**
 * Quantity control with direct entry. `md` is the tactile form (raised minus/plus around a well) for
 * a primary count; `sm` is one recessed well with quiet minus/plus, for rows in a list, so a long
 * list does not turn into a wall of raised buttons. Valid text applies as typed; an invalid draft
 * stays local and, when `track` is on, blocks the plan until fixed.
 */
export function Stepper({
  value,
  onChange,
  labelledBy,
  label,
  min = 1,
  max = 10_000,
  size = 'md',
  track = true,
}: {
  value: number;
  onChange: (n: number) => void;
  labelledBy?: string;
  label?: string;
  min?: number;
  max?: number;
  size?: 'sm' | 'md';
  /** Report invalid drafts to the shared registry (off for previews that never reach the workspace). */
  track?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft === null ? null : parseCount(draft);
  const invalid = parsed !== null && (parsed.kind !== 'ok' || parsed.value < min || parsed.value > max);
  const id = useId();
  const { report } = useValidity();
  useEffect(() => {
    if (!track) return;
    report(id, label ? `${label} count` : 'Count', !invalid);
    return () => report(id, '', true);
  }, [id, invalid, label, report, track]);
  const what = label ?? 'count';
  return (
    <div
      className={`stepper${size === 'sm' ? ' stepper--sm' : ''}`}
      role="group"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
    >
      <Btn
        iconOnly
        variant={size === 'sm' ? 'quiet' : 'secondary'}
        size={size === 'sm' ? 'sm' : 'md'}
        icon="minus"
        aria-label={`Decrease ${what}`}
        disabled={value <= min}
        onClick={() => {
          setDraft(null);
          onChange(Math.max(min, value - 1));
        }}
      />
      <input
        className="stepper__input"
        inputMode="numeric"
        aria-label={label ? `${label} count` : 'Count'}
        value={draft ?? String(value)}
        aria-invalid={invalid || undefined}
        onChange={(e) => {
          setDraft(e.target.value);
          const p = parseCount(e.target.value);
          if (p.kind === 'ok' && p.value >= min && p.value <= max) onChange(p.value);
        }}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => !invalid && setDraft(null)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setDraft(null);
          if (e.key === 'Enter' && !invalid) setDraft(null);
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            setDraft(null);
            onChange(Math.min(max, Math.max(min, value + (e.key === 'ArrowUp' ? 1 : -1))));
          }
        }}
      />
      <Btn
        iconOnly
        variant={size === 'sm' ? 'quiet' : 'secondary'}
        size={size === 'sm' ? 'sm' : 'md'}
        icon="plus"
        aria-label={`Increase ${what}`}
        disabled={value >= max}
        onClick={() => {
          setDraft(null);
          onChange(Math.min(max, value + 1));
        }}
      />
    </div>
  );
}
