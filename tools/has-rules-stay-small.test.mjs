/** Chromium keeps one shared list of what a `:has()` rule may restyle. One rule that ends in "any element" (`> *`, a bare
 * `:not(…)`, a bare `::before`) puts every element on it, and then each press restyles the whole page: in a long article
 * 20 449 elements and about 0.2 s, three to seven times a press (measured 30 December 2026; 1 225 elements since). */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../prototypes/corridor');
const SKIP = new Set(['vendor', 'tools', 'data', 'node_modules', 'test']);
const sheets = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : sheets(join(dir, entry.name));
    return entry.name.endsWith('.css') ? [join(dir, entry.name)] : [];
  });

/** The last compound of a selector: what stands after its last combinator outside brackets. */
function subject(selector) {
  let depth = 0;
  let from = 0;
  for (let i = 0; i < selector.length; i++) {
    if (selector[i] === '\\') i++;
    else if ('(['.includes(selector[i])) depth++;
    else if (')]'.includes(selector[i])) depth--;
    else if (!depth && /[\s>+~]/u.test(selector[i])) from = i + 1;
  }
  return selector.slice(from);
}
/** Nothing in it names an element: no tag, class, id or attribute outside a `:not()`. */
const names = (compound) =>
  /[#.[&]|[a-z]/iu.test(
    compound
      .replace(/:not\((?:[^()]|\([^()]*\))*\)/gu, '')
      .replace(/::?[a-z-]+(?!\()/giu, '')
      .replace(/:(?:is|where)(?=\()/giu, ''),
  );

export function wide(css) {
  const found = [];
  postcss.parse(css).walkRules((rule) => {
    const parents = [];
    for (let up = rule.parent; up; up = up.parent) if (up.selector) parents.push(up.selector);
    for (const one of rule.selectors) {
      const end = subject(one.trim());
      const before = [...parents, one.trim().slice(0, -end.length || undefined)].join(' ');
      if (before.includes(':has(') && !names(end)) found.push(one.trim());
    }
  });
  return found;
}

it('knows such a rule when it sees one, nested or not', () => {
  expect(
    wide('#a:has(> h2) > * {} #a:has(> h2) > :not(.b) {} #a:has(> h2) .c > * + *::before {}'),
  ).toHaveLength(3);
  expect(wide('body:has(#a) { & > .b > svg * { color: red } }')).toHaveLength(1);
  expect(
    wide(
      '#a:has(> h2) > .b {} #a > h2 ~ * {} #a:has(> h2)::before {} #a:has(> h2) > :is(.b, svg) {} body:has(#a) { & > .b {} }',
    ),
  ).toEqual([]);
});
it('no rule of the app that asks :has() ends in "any element"', () => {
  const files = sheets(ROOT);
  expect(files.length).toBeGreaterThan(20);
  expect(
    files.flatMap((file) =>
      wide(readFileSync(file, 'utf8')).map((one) => `${file.slice(ROOT.length + 1)}: ${one}`),
    ),
  ).toEqual([]);
});
