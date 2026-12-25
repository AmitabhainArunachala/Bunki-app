/* global URL */
/** Every control works under a finger on an iPhone: at least 44 px tall. This reads the declared sizes, not a layout; the
 * drawn sizes are the browser suites' to prove. */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const css = readFileSync(new URL('../prototypes/corridor/corridor.css', import.meta.url), 'utf8');
const rule = (selector) => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('touch targets in the review and on the word page', () => {
  for (const selector of ['.anki-undo-slot .review-undo', '.ws-encounter-practice-btn'])
    test(`${selector} is at least 44 px tall`, () => {
      const height = Number(/min-height:\s*(\d+)px/u.exec(rule(selector))?.[1]);
      expect(height).toBeGreaterThanOrEqual(44);
    });

  test('Undo stands on the same line as the controls beside it', () => {
    const top = (selector) => /\btop:\s*([^;]+);/u.exec(rule(selector))?.[1];
    expect(top('.anki-undo-slot')).toBe(top('.zen-exit,\n.zen-more'));
  });
});
