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
/** Cuts at the commas outside brackets. */
function branches(list) {
  const out = [''];
  let depth = 0;
  for (let i = 0; i < list.length; i++) {
    if ('(['.includes(list[i])) depth++;
    else if (')]'.includes(list[i])) depth--;
    if (list[i] === ',' && !depth) out.push('');
    else out[out.length - 1] += list[i] === '\\' ? list[i] + list[++i] : list[i];
  }
  return out;
}
/** Does it name an element: a tag, class, id or attribute of its own, or one in every branch of an `:is()` or `:where()`?
 * What another pseudo-class holds (`:not()`, `:has()`, `:nth-child()`, `:lang()`) names none. `&` is the rule around it. */
function names(compound, around) {
  let own = '';
  const inside = [];
  for (let i = 0, depth = 0, from = 0; i < compound.length; i++) {
    const closes = ')]'.includes(compound[i]);
    if (closes && --depth === 0 && compound[i] === ')')
      inside.push([own.match(/[a-z-]*$/iu)[0].toLowerCase(), compound.slice(from, i)]);
    if (compound[i] === '\\') i++;
    else if ('(['.includes(compound[i])) {
      if (depth++ === 0) {
        from = i + 1;
        if (compound[i] === '[') return true;
      }
    } else if (!closes && !depth) own += compound[i];
    if (closes && !depth) own += ' ';
  }
  return (
    /[#.a-z]/iu.test(own.replace(/::?[a-z-]+/giu, '')) ||
    (own.includes('&') &&
      !!around &&
      around.selectors.every((one) => names(subject(one.trim()), up(around)))) ||
    inside.some(
      ([kind, list]) =>
        (kind === 'is' || kind === 'where') &&
        branches(list).every((one) => names(subject(one.trim()), around)),
    )
  );
}
/** The rule a rule stands in, over any @media between. */
function up(rule) {
  let at = rule.parent;
  while (at && !at.selectors) at = at.parent;
  return at;
}

export function wide(css) {
  const found = [];
  postcss.parse(css).walkRules((rule) => {
    const parents = [];
    for (let up = rule.parent; up; up = up.parent) if (up.selector) parents.push(up.selector);
    for (const one of rule.selectors) {
      const end = subject(one.trim());
      const before = [...parents, one.trim().slice(0, -end.length || undefined)].join(' ');
      if (before.includes(':has(') && !names(end, up(rule))) found.push(one.trim());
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
it.each([
  ':is(*)',
  ':where(*)',
  ':is(*, .b)',
  ':is(:not(.b))',
  ':nth-child(n)',
  ':nth-child(2n + 1)',
  ':lang(ja)',
  ':has(.b)',
  ':not(.b):where(*)',
  ':not(:is(.a, :not(:is(.b, .c))))',
  ':hover::before',
  '*|*',
  '[data-a]:is(*) > *',
])('… however it is written: %s', (end) => {
  expect(wide(`#a:has(> h2) > ${end} {}`)).toHaveLength(1);
  expect(wide(`body:has(#a) { @media print { & ${end} {} } }`)).toHaveLength(1);
});
it('… and `&` is what the rule around it is', () => {
  expect(wide('#a:has(> h2) > * { &:hover {} }')).toHaveLength(2);
  expect(wide('#a:has(> h2) > .b { &:hover {} @media print { &::before {} } }')).toEqual([]);
});
it.each([
  'b',
  '.b:not(.c)',
  '#b',
  '[data-b]',
  ':is(.b, svg)',
  ':where(.b > .c, [d]):hover',
  '.b\\:c',
  '*:is(.b)',
  '.b:has(*)::after',
])('a last part that names an element is let be: %s', (end) => {
  expect(wide(`#a:has(> h2) > ${end} {}`)).toEqual([]);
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
