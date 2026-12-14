import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/styles/tokens.css', 'utf8');

/** The declaration block that starts with `selector {`. */
function block(selector: string): string {
  const at = css.indexOf(selector);
  if (at < 0) throw new Error(`block ${selector} missing`);
  const open = css.indexOf('{', at);
  return css.slice(open + 1, css.indexOf('}', open));
}
const THEMES = {
  light: block("[data-theme='light']"),
  dark: block("[data-theme='dark']"),
} as const;

const token = (theme: keyof typeof THEMES, name: string): string => {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\b`).exec(THEMES[theme]);
  if (!m) throw new Error(`${theme} token ${name} missing`);
  return m[1]!;
};
const lum = (hex: string) => {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const ratio = (theme: keyof typeof THEMES, a: string, b: string) => {
  const [x, y] = [lum(token(theme, a)), lum(token(theme, b))].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

const SURFACES = ['canvas', 'surface', 'surface-raised', 'surface-tint', 'hero', 'inset', 'field'];

/** Normal-size text pairs: 4.5:1. */
const TEXT: [string, string][] = [
  ...SURFACES.flatMap((s) => [['text', s] as [string, string], ['muted', s] as [string, string]]),
  ['text', 'field-focus'],
  ['action-ink', 'action'],
  ['secondary-ink', 'secondary'],
  ['accent-ink', 'accent'],
  ['disabled-ink', 'disabled'],
  ['toast-ink', 'toast-bg'],
  ['success', 'surface-raised'],
  ['success', 'success-subtle'],
  ['warning', 'surface-raised'],
  ['warning', 'warning-subtle'],
  ['error', 'surface-raised'],
  ['error', 'error-subtle'],
  ['error', 'field'],
  ['info', 'info-subtle'],
  ['info', 'surface-raised'],
];

/**
 * Component boundaries, state cues and focus: 3:1 (WCAG 1.4.11). Text-labelled buttons are
 * identified by their label, so a secondary button's lower edge is decoration and is not listed.
 */
const NON_TEXT: [string, string][] = [
  ['field-edge', 'field'],
  ['field-edge', 'surface'],
  ['focus', 'canvas'],
  ['focus', 'surface'],
  ['focus', 'surface-raised'],
  ['focus', 'field'],
  ['action', 'surface'],
  ['action', 'surface-raised'],
  ['action-base', 'surface'],
  ['pip-on', 'field'],
  ['pip-on', 'surface-raised'],
  ['error', 'surface'],
  ['brand-ink', 'brand'],
  ['progress', 'field'],
];

describe.each(Object.keys(THEMES) as (keyof typeof THEMES)[])('%s theme: WCAG 2.2 AA contrast', (theme) => {
  it.each(TEXT)('%s on %s >= 4.5:1', (fg, bg) => expect(ratio(theme, fg, bg)).toBeGreaterThanOrEqual(4.5));
  it.each(NON_TEXT)('%s on %s >= 3:1', (fg, bg) => expect(ratio(theme, fg, bg)).toBeGreaterThanOrEqual(3));
});
