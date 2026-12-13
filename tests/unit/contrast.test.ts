import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/styles/tokens.css', 'utf8');
const token = (name: string): string => {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!m) throw new Error(`token ${name} missing`);
  return m[1]!;
};
const lum = (hex: string) => {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(token(a)), lum(token(b))].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

describe('WCAG 2.2 AA contrast of design tokens', () => {
  it.each([
    ['text', 'canvas'],
    ['text', 'surface'],
    ['text', 'sunken'],
    ['muted', 'canvas'],
    ['muted', 'surface'],
    ['muted', 'sunken'],
    ['selected-text', 'selected'],
    ['selected', 'surface'],
    ['selected', 'selected-subtle'],
    ['success', 'surface'],
    ['success', 'success-subtle'],
    ['warning', 'warning-subtle'],
    ['warning', 'surface'],
    ['error', 'surface'],
    ['error', 'error-subtle'],
  ])('%s on %s >= 4.5:1', (fg, bg) => expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5));

  it.each([
    ['control-border', 'surface'],
    ['control-border', 'canvas'],
    ['focus', 'canvas'],
    ['focus', 'surface'],
    ['selected', 'canvas'],
  ])('%s on %s >= 3:1 (components, focus)', (fg, bg) => expect(ratio(fg, bg)).toBeGreaterThanOrEqual(3));
});
