/**
 * node prototypes/corridor/tools/test-shelf-evidence.mjs
 * Optional, after publishing the bank and shelf into separate staging dirs:
 * node ... --root prototypes/corridor --shelf SHELF_STAGE --bank BANK_STAGE
 * Does not issue any HTTP, browser, learner-store or audio operations.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { exampleIndexFile, exampleIndexShard } from '../modules/example-evidence.mjs';
import {
  SHELF_MANIFEST, SHELF_POOLS, SHELF_SHARDS, findShelfExamples, shelfIndexFile,
} from '../modules/shelf-evidence.mjs';
import { createShelfIndex, emitShelfIndex } from './build-shelf-evidence.mjs';

const sha256 = s => createHash('sha256').update(s, 'utf8').digest('hex');
const copy = structuredClone;
const pin = 'fixture-pin';
function token(s, r, more = {}) {
  return { b: s, s, r, p: '名詞', c: true, f: [{ t: s, r }], ...more };
}
const stop = { s: '。', b: '。', c: false, p: '補助記号', f: [{ t: '。' }] };
const rice = r => token('米', r);
const word = () => token('参拝', 'さんぱい');
function article(id, tokens, pool = 'original', archived = false) {
  const source = pool === 'original' ? 'bunki-original-reading-catalog'
    : pool === 'proprietary_safe' ? 'ja.wikinews' : 'ja.wikipedia';
  const file = (archived ? 'archive/' : '') + id + '.json';
  return { id, file, pool, source, title: 'No title duplicated ' + id,
    attribution: 'No attribution duplicated ' + id, licence: 'test-only', url: '',
    text: tokens.map(t => t.s).join(''), tokens, paras: [tokens.length] };
}
function synthetic(articles, notes = {}, hidden = []) {
  const make = rows => rows.map(({ tokens, text, paras, ...row }) => row);
  const index = { articles: make(articles.filter(a => !a.file.startsWith('archive/'))),
    libraryVisibility: { schema: 1, kind: 'bunki-library-visibility', id: 'library-20261003-apply-cuts',
      active: true, hideIds: hidden } };
  const archive = { articles: make(articles.filter(a => a.file.startsWith('archive/'))) };
  const lookup = new Map(articles.map(a => [a.id, a]));
  const data = { dictionaryPin: { release: pin }, index, archive,
    sidecar: { schemaVersion: 1, pin, articles: notes },
    readArticle: row => {
      assert(!hidden.includes(row.id), 'hidden body was read');
      return lookup.get(row.id);
    } };
  return { data, lookup };
}
function fakeBook(form, owners) {
  return { v: 1, pin, bankHash: '1'.repeat(64), per: 1, count: 1, packs: ['2'.repeat(64)],
    shard: exampleIndexShard(form), owners: { [form]: owners }, kanaBlocks: {}, rows: {} };
}

const src = synthetic([
  article('withheld', [word(), stop, word(), stop, word(), stop]),
  article('first', [rice('べい'), stop, word(), word(), stop, word(), stop,
    rice('こめ'), rice('べい'), stop, token('読ん', 'よん', { b: '読む', p: '動詞' }), stop]),
  article('hidden', [word(), token('隠語', 'いんご'), stop]),
  article('second', [token('入口', 'いりぐち'), stop, word(), stop], 'share_alike'),
  article('third', [word(), stop], 'proprietary_safe', true),
], { withheld: { 0: ['name', 'review'], 2: ['reading', 'review'], 4: ['900', 0, 'agree'] },
  second: { 2: ['100', 0, 'review', 1] } }, ['hidden']);
const result = createShelfIndex(src.data);
const repeated = createShelfIndex(src.data);
assert.deepEqual(repeated, result);
assert.deepEqual(emitShelfIndex(repeated), emitShelfIndex(result));
assert.deepEqual([result.metrics.curated, result.metrics.archive, result.metrics.hidden], [3, 1, 1]);
assert.deepEqual([result.metrics.indexed, result.metrics.content, result.forms.size], [13, 13, 4]);
assert(!result.forms.has('隠語'));
assert.equal(result.bins.size, SHELF_POOLS.length * SHELF_SHARDS);
const publicBytes = JSON.stringify([result.manifest, ...result.bins.values()]);
for (const forbidden of ['No title duplicated', 'No attribution duplicated', '参拝参拝', 'hidden', '隠語'])
  assert(!publicBytes.includes(forbidden));
const posted = JSON.parse(result.bins.get(shelfIndexFile('original', '参拝'))).rows['参拝'];
assert.deepEqual(posted.find(group => group[3] === 'token')[6], [1, 2, 0, 1, 2, 1, 1, 5, 0]);
assert.equal(shelfIndexFile('private', '参拝'), null);
assert.equal(shelfIndexFile('original', ''), null);

function plan(fixture = src, built = result) {
  const paths = [], loads = [];
  const options = {
    personalHost: false, form: '参拝', query: { reading: 'サンパイ', seq: '100' },
    book: fakeBook('参拝', [['100', 'さんぱい', [0, 1]]]),
    manifestSha256: emitShelfIndex(built).manifestSha256, sha256,
    eligible: id => fixture.lookup.has(id) && id !== 'hidden',
    loadShard(path) {
      paths.push(path);
      return path === SHELF_MANIFEST ? copy(built.manifest) : JSON.parse(built.bins.get(path));
    },
    loadArticle(id) {
      loads.push(id);
      return copy(fixture.lookup.get(id));
    },
  };
  return { options, paths, loads, read: extra => findShelfExamples({ ...options, ...extra }) };
}

// The sealed index still addresses the same occurrence across an unpunctuated heading.
const separateLines = article('separate-lines', [{ s: '前', c: false }, word(), { s: '後', c: false }, stop]);
separateLines.paras = [1, 2];
const separate = synthetic([separateLines]);
const separated = await plan(separate, createShelfIndex(separate.data)).read();
assert.deepEqual(separated.map(row => [row.start, row.offset, row.index, row.tokens.map(t => t.s)]),
  [[1, 0, 1, ['参拝']]]);

const cold = plan();
const rows = await cold.read();
assert.deepEqual(rows.map(r => [r.passage, r.start, r.offset, r.index]), [
  ['first', 2, 0, 2], ['first', 5, 0, 5], ['second', 2, 0, 2], ['third', 0, 0, 0],
]);
assert.equal(rows[0].tokens.map(t => t.s).join(''), '参拝参拝。');
assert.equal(rows[2].sense, 0);
assert.equal(rows[3].archive, true);
assert.deepEqual(cold.loads, ['first', 'second', 'third']);
assert.deepEqual(cold.paths, [SHELF_MANIFEST, ...SHELF_POOLS.map(pool => shelfIndexFile(pool, '参拝'))]);
assert.deepEqual(await cold.read(), rows, 'cold and warm resolve identically');
const selected = await cold.read({ preferred: { passage: 'first', index: 3 }, cap: 1 });
assert.deepEqual(selected.map(r => [r.start, r.index, r.offset]), [[2, 3, 1]]);
assert.equal((await cold.read({ preferred: { passage: 'third', index: 0 }, cap: 1 }))[0].passage, 'third');
assert.deepEqual((await cold.read({ purpose: 'sense', query: { reading: 'さんぱい',
  seq: 100, sense: { seq: '100', k: 0 } } })).map(r => r.passage), ['second']);
assert.deepEqual(await cold.read({ purpose: 'sense' }), []);
assert.deepEqual(await cold.read({ query: { reading: 'さんぱい', seq: '100', sense: 1 } }), []);
assert.deepEqual(await cold.read({ query: { reading: 'さんぱい', seq: '100', sense: 0, senseBase: 1 } }), []);
assert.deepEqual(await cold.read({ query: { reading: 'さんぱい', seq: '900' } }), []);
assert.deepEqual(await cold.read({ book: fakeBook('参拝', []) }), []);
const ambiguous = fakeBook('参拝', [['100', 'さんぱい', [0]], ['200', 'さんぱい', [0]]]);
assert.deepEqual((await cold.read({ book: ambiguous })).map(r => r.passage), ['second']);
assert.deepEqual(await cold.read({ book: ambiguous, query: { reading: 'さんぱい' } }), []);

const differentReading = fakeBook('参拝', [['100', 'さんぱい', [0]], ['200', 'べつ', [0]]]);
assert.deepEqual((await cold.read({ book: differentReading })).map(r => r.passage), ['second']);
const kanaSrc = synthetic([article('kana', [token('あ', 'あ'), stop, token('あ', 'あ', { p: '感動詞' }), stop])]);
const kanaPlan = plan(kanaSrc, createShelfIndex(kanaSrc.data));
const kanaBook = fakeBook('あ', [['444', 'あ', [0]]]);
kanaBook.kanaBlocks['あ'] = [['444', null], ['445', ['pref']]];
assert.deepEqual((await kanaPlan.read({ form: 'あ', query: { seq: '444', reading: 'あ' },
  book: kanaBook })).map(r => r.index), [2]);
const nameSrc = synthetic([article('compound', [token('東京', 'とうきょう'), word(), token('会', 'かい')])]);
const namePlan = plan(nameSrc, createShelfIndex(nameSrc.data));
assert.deepEqual(await namePlan.read(), []);
assert.equal(namePlan.loads.length, 0);

const riceRequest = { form: '米', query: { seq: '300', reading: 'こめ' },
  book: fakeBook('米', [['300', 'こめ', [0]], ['300', 'べい', [0]]]) };
assert.deepEqual((await cold.read(riceRequest)).map(r => r.index), [7]);
assert.deepEqual((await cold.read({ ...riceRequest, fit: 'alternate' })).map(r => [r.index, r.reading]),
  [[0, 'べい'], [8, 'べい']]);
assert.deepEqual(await cold.read({ ...riceRequest, fit: 'alternate', purpose: 'reading' }), []);
assert.deepEqual(await cold.read({ ...riceRequest, fit: 'alternate',
  book: fakeBook('米', [['300', 'こめ', [0]], ['300', 'べい', [1]]]) }), []);
assert.deepEqual((await cold.read({ form: '読む', book: fakeBook('読む', [['500', 'よむ', [0]]]),
  query: { reading: 'よむ' } })).map(r => [r.index, r.reading, r.tokens[0].s]), [[10, 'よむ', '読ん']]);

for (const extra of [{ personalHost: true }, { personalHost: undefined }, { query: { imported: true } },
  { preferred: { private: true } }, { cap: 0 }, { cap: Infinity }, { eligible: null }, { sha256: null },
  { signal: AbortSignal.abort() }]) {
  const p = plan();
  assert.deepEqual(await p.read(extra), []);
  assert.deepEqual([p.paths, p.loads], [[], []]);
}
const denied = plan();
assert.deepEqual(await denied.read({ eligible: () => 'yes' }), []);
assert.deepEqual(denied.loads, []);
const narrowed = plan();
assert.deepEqual((await narrowed.read({ cap: 1, eligible: id => id !== 'first' })).map(r => r.passage), ['second']);
assert.deepEqual(narrowed.loads, ['second']);
const missing = plan();
assert.deepEqual((await missing.read({ cap: 1, loadArticle(id) {
  if (id === 'first') throw new Error('offline');
  return missing.options.loadArticle(id);
} })).map(r => r.passage), ['second']);
const evicted = plan();
let visible = true;
assert.deepEqual((await evicted.read({ eligible: id => id !== 'first' || visible,
  loadArticle(id) { if (id === 'second') visible = false; return evicted.options.loadArticle(id); } }))
  .map(r => r.passage), ['second', 'third']);
const interrupted = plan(), ctrl = new AbortController();
assert.deepEqual(await interrupted.read({ signal: ctrl.signal,
  loadArticle(id) { ctrl.abort(); return interrupted.options.loadArticle(id); } }), []);
assert.equal(interrupted.loads.length, 1);

for (const mutate of [
  a => a.tokens.unshift(stop), a => { a.tokens[2].r = 'ほか'; }, a => { a.tokens[0].s = '別'; },
  a => { a.id = 'other'; }, a => { a.licence = 'other'; }, a => { a.text = ''; },
  a => { a.private = true; }, a => { a.libraryCandidate = {}; }, a => { a.tokens[2].seq = '999'; },
]) {
  const p = plan();
  assert.deepEqual(await p.read({ eligible: id => id === 'first',
    loadArticle(id) { const a = p.options.loadArticle(id); mutate(a); return a; } }), []);
}
const race = plan();
let old;
assert.deepEqual((await race.read({ loadArticle(id) {
  const a = race.options.loadArticle(id);
  if (id === 'first') old = a;
  else old.tokens[2].s = '別';
  return a;
} })).map(r => r.passage), ['second', 'third']);
const stale = plan();
assert.deepEqual(await stale.read({ manifestSha256: '0'.repeat(64) }), []);
assert.deepEqual(await stale.read({ book: { ...stale.options.book, pin: 'moved' } }), []);
assert.deepEqual(await stale.read({ loadShard(path) {
  const data = stale.options.loadShard(path);
  if (path !== SHELF_MANIFEST) data.rows = {};
  return data;
} }), []);
assert.deepEqual(stale.loads, []);
const variants = synthetic([article('other', [
  token('参拝', '', { f: [] }), token('参拝', 'さんぱい', { f: [{ t: '他', r: 'さんぱい' }] }),
  token('参拝', 'さんぱい', { seq: '100', sense: { seq: '200', k: 0 } }),
  token('参拝', 'さんぱい', { c: false }), stop, word(),
])]);
const limited = createShelfIndex(variants.data);
assert.equal(limited.metrics.indexed, 4);
assert.deepEqual((await plan(variants, limited).read({ cap: 1 })).map(r => [r.index, r.tokens.length]), [[5, 1]]);
const many = synthetic(Array.from({ length: 32 }, (_, n) => article('volume-' + n, [word(), stop])));
const bounded = plan(many, createShelfIndex(many.data));
let outages = 0;
assert.deepEqual(await bounded.read({ cap: 1, loadArticle() { outages++; return null; } }), []);
assert.equal(outages, 4);

for (const mutate of [
  f => { f.data.index.articles[0].file = '../private.json'; },
  f => { f.data.index.articles[0].imported = true; },
  f => { f.data.index.articles[0].pool = 'share_alike'; },
  f => { f.data.index.articles.push(f.data.index.articles[0]); },
  f => { f.data.sidecar.pin = 'moved'; },
  f => { f.data.sidecar.articles = { book: { 90: ['100', 0, 'review'] } }; },
  f => { f.data.readArticle = () => null; },
  f => { f.lookup.get('book').tokens = []; },
]) {
  const f = synthetic([article('book', [word(), stop])]);
  mutate(f);
  assert.throws(() => createShelfIndex(f.data));
}

const { values } = parseArgs({ options: {
  root: { type: 'string' }, shelf: { type: 'string' }, bank: { type: 'string' },
} });
if (values.root || values.shelf || values.bank) {
  const { root, shelf, bank } = values;
  assert(root && shelf && bank, 'pass --root --shelf --bank together');
  const read = (base, path) => JSON.parse(readFileSync(join(base, path), 'utf8'));
  const base = join(root, 'data/articles');
  const admitted = new Map();
  for (const name of ['index.json', 'archive-index.json']) {
    const cat = read(base, name);
    for (const m of cat.articles) if (!admitted.has(m.id) && !m.libraryCandidate &&
      !(cat.libraryVisibility?.active && cat.libraryVisibility.hideIds.includes(m.id))) admitted.set(m.id, m);
  }
  const form = '参拝', passage = 'bunki-essay-n2-feel-jingu-musubi';
  const book = read(bank, exampleIndexFile(form));
  const manifestSha256 = sha256(readFileSync(join(shelf, SHELF_MANIFEST), 'utf8'));
  let count = 0;
  const opts = { form, query: { reading: 'さんぱい' }, book, manifestSha256, sha256,
    personalHost: false, eligible: id => admitted.has(id),
    loadShard: path => readFileSync(join(shelf, path), 'utf8'),
    loadArticle(id) { count++; return read(base, admitted.get(id).file); } };
  const fresh = await findShelfExamples(opts);
  assert(fresh.length > 0, 'cold Search should have at least one verified shelf sentence');
  assert(count <= 12);
  count = 0;
  const chosen = await findShelfExamples({ ...opts, preferred: { passage, index: 523 }, cap: 1 });
  assert.deepEqual(chosen.map(h => [h.passage, h.start, h.index, h.offset, h.tokens[h.offset].s]),
    [[passage, 523, 523, 0, '参拝']]);
  assert.equal(count, 1);
}
console.log('ok shelf evidence' + (values.root ? ' and staged catalog' : ' (synthetic only)'));
