/** Whether a test file still demands everything it demanded at the ground.
 *
 * A move may point a test at a new file, and a later change may add cases. Neither may take an assertion away or make one
 * weaker. So each file is cut into its demands, and every demand of the ground has to stand in the file today:
 *   - the name of each case, with how it is called (`test`, `it`, `test.skip`, …)
 *   - each assertion (`expect(…).toBe(…)`, `assert.equal(…)`, `if (…) failures.push(…)`), without the entries of the
 *     lists in it
 *   - each entry of a list or a table that is expected, so that an added entry is allowed and a removed one is not
 * The path of a script (`corridor.js`, `modules/worlds.mjs`) counts as "some file", wherever it is written. Comments,
 * spacing and the order of entries do not count. What only prepares a case (its fakes, its lifts) is not compared: that
 * is the second reader's work. */
import { tree, walk } from './source.mjs';

const FILE = /(?:[\w.@-]*\/)*[\w@-][\w.@-]*\.(?:mjs|js)(?![\w])/gu;
const RUNNERS = /^(?:test|it|describe|suite)$/u;
export const LOOSE =
  /^(?:ok|match|doesNotMatch|toMatch|toContain|toBeTruthy|toBeDefined|includes)$/u;
export const STRICT =
  /^(?:equal|strictEqual|deepEqual|deepStrictEqual|toBe|toEqual|toStrictEqual|toHaveLength)$/u;

/** One node as text without comments or spacing; lists and tables stand as a bare pair of brackets when `lists` is set. */
function print(text, node, lists = false) {
  if (!node) return '';
  if (lists && node.type === 'ArrayExpression') return '[…]';
  if (lists && node.type === 'ObjectExpression') return '{…}';
  if (node.type === 'Literal' && typeof node.value === 'string')
    return JSON.stringify(node.value.replace(FILE, '<file>'));
  if (node.type === 'TemplateElement') return node.value.raw.replace(FILE, '<file>');
  const parts = [];
  let at = node.start;
  const below = [];
  walk(node, (one) => {
    if (one === node) return true;
    below.push(one);
    return false;
  });
  for (const one of below.sort((a, b) => a.start - b.start)) {
    if (one.start < at) continue; // { name } is one word for a key and its value
    parts.push(squeeze(text.slice(at, one.start)), print(text, one, lists));
    at = one.end;
  }
  parts.push(squeeze(text.slice(at, node.end)));
  return parts.join('');
}
const squeeze = (text) =>
  text
    .replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/gu, ' ')
    .replace(/\s+/gu, ' ')
    .replace(/\s*([(){}[\],;:=<>+?&|!])\s*/gu, '$1')
    .replace(/,([)\]}])/gu, '$1');

/** A demand without spacing and kinds of quotes, to find one that a person has copied by hand. */
export const bare = (text) =>
  text
    .replace(FILE, '<file>')
    .replace(/\s+|['"`;]/gu, '')
    .replace(/,(?=[)\]}])/gu, '');

/** The first name of a chain such as expect(x).not.toBe or assert.deepEqual, and its last. */
function chain(node) {
  let one = node.callee;
  let last = '';
  while (one) {
    if (one.type === 'MemberExpression') {
      last ||= one.property.name;
      one = one.object;
    } else if (one.type === 'CallExpression') one = one.callee;
    else break;
  }
  return { first: one?.name ?? '', last };
}

/** Every demand of one test file, counted. */
export function demandsOf(text) {
  const counts = new Map();
  let cases = 0;
  let loose = 0;
  let strict = 0;
  const add = (what) => counts.set(what, (counts.get(what) ?? 0) + 1);
  const entries = (node) =>
    walk(node, (one) => {
      if (/^(?:Arrow)?Function/u.test(one.type)) return false;
      if (one.type === 'ArrayExpression')
        for (const entry of one.elements) if (entry) add(`entry ${print(text, entry, true)}`);
      if (one.type === 'ObjectExpression')
        for (const entry of one.properties)
          if (entry.key?.name !== 'timeout') add(`entry ${print(text, entry, true)}`);
      return true;
    });
  const program = tree(text);
  // the tables a file keeps at its top are what its assertions compare with
  for (const statement of program.body)
    if (statement.type === 'VariableDeclaration')
      for (const { init } of statement.declarations)
        if (/^(?:Array|Object)Expression$/u.test(init?.type ?? '')) entries(init);
  walk(program, (node, parent) => {
    // a plain program keeps a list of what went wrong instead of asserting
    if (node.type === 'IfStatement' && !/IfStatement|ForStatement/u.test(node.consequent.type)) {
      const then = print(text, node.consequent, true);
      if (/\b(?:failures|problems|errors)\.push\(/u.test(then))
        add(`assertion if ${print(text, node.test)} ${then}`);
    }
    if (node.type !== 'CallExpression') return true;
    const { first, last } = chain(node);
    const outermost = parent?.type !== 'MemberExpression' && parent?.callee !== node;
    if (RUNNERS.test(first) && outermost) {
      cases += /^(?:test|it)$/u.test(first) ? 1 : 0;
      add(`case ${print(text, node.callee)} ${print(text, node.arguments[0])}`);
      return true;
    }
    if (/^(?:expect|assert|must|ok|equal|deepEqual|strictEqual)$/u.test(first) && outermost) {
      add(`assertion ${print(text, node, true)}`);
      entries(node);
      if (LOOSE.test(last)) loose += 1;
      if (STRICT.test(last)) strict += 1;
    }
    return true;
  });
  return { counts, cases, loose, strict, text: bare(print(text, program)) };
}

/** What the ground demanded and the file of today does not, and how many cases each has. */
export function lostDemands(before, now) {
  const old = demandsOf(before);
  const today = demandsOf(now);
  const lost = [];
  // the name of a function that is lifted from the app may move from a list at the top into the lift itself
  const lifted = new Set();
  walk(tree(now), (node) => {
    if (node.type === 'CallExpression' && node.callee.name === 'corridorDeclarations')
      for (const list of node.arguments)
        for (const entry of list.elements ?? []) lifted.add(`entry ${print(now, entry, true)}`);
    return true;
  });
  for (const [what, times] of old.counts)
    if ((today.counts.get(what) ?? 0) < times && !lifted.has(what))
      lost.push(times > 1 ? `${what} (${times} times)` : what);
  // a case that is there and does not run is a case taken away
  const off = (text) =>
    (text.match(/\.(?:skip|todo|only|skipIf|runIf)\b|\bskip\s*:/gu) ?? []).length;
  if (off(now) > off(before)) lost.push(`${off(now) - off(before)} cases switched off`);
  return { lost, cases: [old.cases, today.cases], loose: [old.loose, today.loose], old, today };
}
