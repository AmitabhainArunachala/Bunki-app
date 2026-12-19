// Candidate only. BT names one isolated source tree. No profile, app or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.cwd();
const load = (rel) => import(pathToFileURL(resolve(root, rel)).href);
const mod = (name) => load('prototypes/corridor/modules/' + name + '.mjs');
const { buildEncounterIndex } = await load('scripts/build-encounter-index.mjs');
const { makeOccurrence: at } = await mod('second-encounter');
const { projectEncounterEvidence: project } = await mod('encounter-evidence');
const { readingInvitation: invite } = await mod('reading-invitation');
const { prepareReadingLight: open } = await mod('reading-light');
const { unmarkedLines } = await mod('reading-leaves');

const ink = (s) => ({ s, c: false }),
  word = (s, r) => ({ s, b: s, r, c: true });
const rain = word('雨', 'あめ'),
  dog = word('犬', 'いぬ'),
  cat = word('猫', 'ねこ');
function page(name, ...tokens) {
  const id = 'bunki-graded-n4-' + name;
  return {
    id,
    file: id + '.json',
    title: '練習 ' + name,
    pool: 'original',
    lane: 'graded',
    source: 'bunki-original-reading-catalog',
    licence: 'Bunki original',
    truncated: false,
    authorLevel: 'N4',
    tokens,
  };
}
const a = page('porch', ink('庭に'), dog, ink('がいる。'));
const b = page('walk', rain, ink('の中、'), dog, ink('が走った。'));
const c = page('room', cat, ink('が眠っている。'));
const d = page('window', ink('窓から'), cat, ink('が見えた。'));
const e = page('yard', ink('近所の'), dog, ink('がほえた。'));
const A = at(a, 1),
  B = at(b, 2),
  C = at(c, 0),
  R = at(b, 0);
const source = ({ passage, index, word, reading }) => ({ passage, index, word, reading });
const cap = (x, kind, ts, id = 'event-' + ts) => ({
  id,
  kind,
  ts,
  lemma: x.word,
  reading: x.reading,
  surface: x.surface,
  contextTaskKey: x.passage,
  contextSentence: x.quote,
  source: { context: x.quote },
});
const keep = (x, ts) => ({
  t: 'word',
  id: x.word,
  ts,
  cueReading: x.reading,
  ctx: { p: x.passage, i: x.index, scope: 'sent' },
  from: { passage: x.passage, index: x.index },
});
async function arrange(pages = [a, b, c, d]) {
  const map = new Map(pages.map((p) => [p.id, p]));
  const index = await buildEncounterIndex({ articles: pages }, (id) => map.get(id));
  const catalog = pages.map((page) => {
    const row = { ...page };
    delete row.tokens;
    return row;
  });
  const loaded = [],
    done = new Set(),
    refused = new Set();
  const common = {
    mode: 'explore',
    current: () => true,
    allowed: (id) => map.has(id) && !refused.has(id),
    freshTarget: (id) => !done.has(id),
    catalog,
    loadIndex: () => index,
    getArticle: (key) => {
      const id = typeof key === 'string' ? key : key.id;
      loaded.push(id);
      return map.get(id);
    },
  };
  const ask = (captures = [], taken = [], extra = {}) =>
    invite({
      ...common,
      personalHost: false,
      getCaptures: () => captures,
      getTaken: () => taken,
      ...extra,
    });
  const light = (captures = [], extra = {}) =>
    open({
      ...common,
      intent: 'fresh',
      unmarked: true,
      source: source(A),
      getEvidence: (input) =>
        project({
          ...input,
          personalHost: false,
          captures,
          taken: [],
          freshInvitation: !extra.intent || extra.intent === 'fresh',
        }),
      ...extra,
    });
  return { ask, light, done, refused, loaded };
}
test('explicit correction on the same exact occurrence changes the winning text, without rewriting the journal', async () => {
  const { ask } = await arrange();
  const first = cap(A, 'unsure', 5),
    recent = cap(C, 'lookup', 11),
    correction = cap(A, 'known', 9);
  for (const third of [
    cap(A, 'lookup', 10),
    cap(A, 'known', 4),
    cap(A, 'known', 5, 'tied'),
    { ...correction, reading: 'けん' },
    { ...correction, source: { context: '犬はどこ？' } },
  ]) {
    const pick = await ask([recent, third, first]);
    assert.deepEqual(pick.source, source(A));
    assert.equal(pick.kind, 'confused');
  }
  const dup = await ask([first, recent, correction, { ...correction }]);
  assert.equal(dup.kind, 'confused');
  for (const adverse of ['unknown', 'unsure']) {
    const rows = Object.freeze([recent, correction, cap(A, adverse, 5)].map(Object.freeze));
    const changed = await ask(rows);
    assert.equal(changed.kind, 'seen');
    assert.deepEqual(changed.source, source(C));
    assert.equal(changed.leaves[0].target.passage, d.id);
    assert.equal((await ask(rows, [keep(A, 6)])).kind, 'kept');
    assert.equal((await ask([...rows, cap(A, 'unsure', 13)])).kind, 'confused');
    const history = project({
      personalHost: false,
      origin: A,
      candidates: [],
      eligible: (id) => id === a.id,
      articles: [a],
      captures: rows,
    });
    assert.deepEqual(history.map((e) => e.kind).sort(), ['confused', 'seen']);
  }
  assert.equal((await ask([correction])).kind, 'seen');
});
test('a correction in another sentence cannot erase this choice', async () => {
  const f = page('gate', dog, ink('は走った。'), dog, ink('が戻った。'));
  const { ask } = await arrange([f, b, c, d]);
  const pick = await ask([
    cap(at(f, 0), 'unknown', 2),
    cap(at(f, 2), 'known', 3),
    cap(C, 'lookup', 4),
  ]);
  assert.equal(pick.kind, 'confused');
  assert.deepEqual(pick.source, source(at(f, 0)));
});
test('a neighboring lookup or Keep can disqualify a sentence, never rate the target word', async () => {
  const { ask, light } = await arrange([a, b]);
  const rows = [cap(R, 'lookup', 2), cap(A, 'lookup', 4)];
  const ordinary = await light(rows, { intent: 'compare' });
  assert.equal(ordinary.length, 1);
  assert.equal(ordinary[0].evidence.target, null);
  assert.equal(ordinary[0].target.word, '犬');
  assert.equal(await ask(rows), null);
  assert.equal(await ask([rows[1]], [keep(R, 3)]), null);
  assert.deepEqual(await light(rows), []);
  const stale = { ...rows[0], reading: 'う' };
  assert.equal((await ask([stale, rows[1]])).leaves[0].target.passage, b.id);
  const more = await arrange([a, b, e]);
  assert.deepEqual(
    (await more.ask(rows)).leaves.map((x) => x.target.passage),
    [e.id],
  );
});
test('finished destinations are excluded before loading, but a deliberate comparison and a disclosed return survive', async () => {
  const { light, ask, done, refused, loaded } = await arrange([a, b]);
  const leaves = await light();
  assert.equal(leaves.length, 1);
  assert.equal(leaves[0].target.passage, b.id);
  const bookmark = {
    intent: 'fresh',
    active: leaves[0],
    choices: leaves,
    personalized: false,
    revealed: true,
  };
  done.add(a.id);
  assert.equal((await ask([cap(A, 'lookup', 1)])).source.passage, a.id);
  done.add(b.id);
  loaded.length = 0;
  assert.equal(await ask([cap(A, 'lookup', 1)]), null);
  assert.deepEqual(await light(), []);
  assert.ok(!loaded.includes(b.id), 'a finished destination should not consume a cold load');
  assert.deepEqual(await light([], { resume: { ...bookmark, revealed: false } }), []);
  assert.deepEqual((await light([], { resume: bookmark }))[0].target, leaves[0].target);
  assert.equal((await light([], { intent: 'compare' }))[0].target.passage, b.id);
  refused.add(b.id);
  assert.deepEqual(await light([], { resume: bookmark }), []);
  refused.clear();
  done.delete(b.id);
  assert.equal((await light())[0].target.passage, b.id);
  assert.deepEqual(
    await light([], {
      freshTarget: () => {
        throw Error('withdrawn');
      },
    }),
    [],
  );
  assert.equal(await ask([cap(A, 'lookup', 1)], [], { mode: 'test' }), null);
});
test('no typographic echo, repeated page, neighboring sentence on return, or printed reading on the front', () => {
  const leaf = (p, q) => ({
    origin: A,
    target: { ...B, passage: p, quote: q },
    evidence: { origin: null, target: null },
  });
  const lines = [
    leaf('x', '庭に　犬がいる。'),
    leaf('y', '犬（いぬ）が走った。'),
    leaf('a', '犬は１匹です。'),
    leaf('b', '犬は 1匹です。'),
    leaf('a', '犬の絵です。'),
    leaf('c', '犬と遊ぶ。'),
  ];
  assert.deepEqual(unmarkedLines(lines), [lines[2], lines[5]]);
  assert.deepEqual(unmarkedLines(lines, [], lines[2]), [lines[5]]);
  assert.deepEqual(unmarkedLines(lines, [{ anchor: lines[5].target }], lines[2]), []);
});
