/** Mega mission 26: text and control colours meet WCAG 2.2 AA contrast in both themes (computed from styles.css). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '..', '..', '..', 'src', 'v2', 'web', 'styles.css'), 'utf8');
const tokens = Object.fromEntries([...css.matchAll(/--([a-z-]+): light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)/g)].map((m) => [m[1]!, [m[2]!, m[3]!]]));
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
export const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe('contrast', () => {
  it('the formula gives the known extremes', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
  const TEXT: [string, string][] = [['ink', 'paper'], ['ink', 'sheet'], ['ink', 'accent-wash'], ['ink-soft', 'paper'], ['ink-soft', 'sheet'], ['accent', 'paper'], ['accent', 'sheet'], ['accent', 'accent-wash'], ['on-accent', 'accent'], ['note-ink', 'note-wash'], ['danger', 'paper'], ['danger', 'sheet'], ['danger', 'danger-wash'], ['ink', 'danger-wash']];
  it.each(TEXT)('text %s on %s is at least 4.5:1', (a, b) => {
    for (const theme of [0, 1]) expect(contrast(tokens[a]![theme]!, tokens[b]![theme]!)).toBeGreaterThanOrEqual(4.5);
  });
  it.each([['control-line', 'paper'], ['control-line', 'sheet'], ['accent', 'accent-wash'], ['accent', 'paper']])('control edge %s on %s is at least 3:1', (a, b) => {
    for (const theme of [0, 1]) expect(contrast(tokens[a]![theme]!, tokens[b]![theme]!)).toBeGreaterThanOrEqual(3);
  });
});
