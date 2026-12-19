/* global queueMicrotask, setImmediate */
// The actual Reader installer, isolated DOM rows, public authored Q07, and invented refusal controls.
// No profile, personal prose, transport, provider, IndexedDB or playback.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const read = (rel) => readFileSync(resolve(rel), 'utf8');
const prefix = 'prototypes/corridor/';
const load = (rel) => import(pathToFileURL(resolve(prefix + rel)));
const hash = (text) => createHash('sha256').update(text).digest('hex');
const voice = read(prefix + 'modules/voice-layer.mjs');
const { isNormalSpeechText, isJapaneseEnough } = await load(
  'modules/nihongo-speech/audio/speech-text.mjs',
);
const fixture = read('scripts/ci/voice-passage.node.mjs');
assert.equal(hash(fixture), '1e28b94c1536c04795a30d15a3c3c0b44724ec31102654e257042fc5bf90c5a6');
function part(s, start, end) {
  const from = s.indexOf(start),
    to = s.indexOf(end, from + start.length);
  assert(from >= 0 && to > from, start);
  return s.slice(from, to);
}
const imports = {};
for (const [, names, ref] of voice.matchAll(/^import \{([^}]+)\} from ['"]\.\/([^'"]+)['"];?$/gm)) {
  const lib = await load('modules/' + ref);
  for (const x of names
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)) {
    assert(Object.hasOwn(lib, x));
    imports[x] = lib[x];
  }
}
const rehearse = runInNewContext(
  [
    part(fixture, 'const n = (cls,', 'const env='),
    part(fixture, 'const noop=()=>{};', "test('manual preview requires"),
    'rehearsal',
  ].join('\n'),
  { imports, voice, assert, URL, setImmediate, queueMicrotask, runInNewContext },
);

const Q = 'bunki-read-n2-japan-us-chip-fab';
const q07 = read(prefix + 'data/articles/' + Q + '.json');
assert.equal(hash(q07), '5e5287f8844218fd46adc6d0b771f03d8eb05ddd4ab8417d2d336a10e24fc3f1');
const codepoints = (text) => [...text].length;
const japanese = (text) =>
  (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/gu) || []).length;
function article(rows, extra = {}) {
  const paras = [],
    tokens = [];
  for (const row of rows) {
    if (tokens.length) paras.push(tokens.length);
    for (const s of Array.isArray(row) ? row : [row])
      tokens.push(typeof s === 'string' ? { s } : s);
  }
  return {
    id: 'bunki-original-fixture',
    source: 'bunki-original-reading-catalog',
    licence: 'Bunki original',
    title: '題名を読みません。',
    tokens,
    paras,
    ...extra,
  };
}
async function mount(p, { manualPassage = true, annotation = [] } = {}) {
  const session = rehearse({ manualPassage });
  await session.flush();
  const blocks = [{}],
    breaks = new Set(p.paras),
    nodes = [];
  for (const [i] of p.tokens.entries()) {
    if (breaks.has(i)) blocks.push({});
    const block = blocks.at(-1);
    nodes.push({
      dataset: {
        index: String(i),
        ...(annotation.includes(i) ? { readerAnnotation: 'true' } : {}),
      },
      isConnected: true,
      closest: (q) => (q === 'p.reader-prose' ? block : null),
    });
  }
  const root = {
    querySelectorAll: (q) => {
      assert.equal(q, '.tok[data-index]');
      return nodes;
    },
  };
  const old = session.doc.getElementById;
  session.doc.getElementById = (id) => (id === 'reader' ? root : old(id));
  assert.equal(session.reads.length, 0);
  session.api.reader.toggle(p);
  assert.equal(session.warms.length, 0);
  return { session, nodes };
}
function checkPlan(f, p, { small = false } = {}) {
  assert.equal(f.session.reads.length, 1, 'one Play reads the whole page');
  const req = f.session.reads[0];
  assert.equal(req.press, true);
  assert.equal(req.from, 0);
  assert.equal(req.prefetch, 0);
  assert.equal(req.voiceKey, 'article:' + p.id);
  const seen = [];
  for (const { text, els } of req.sentences) {
    assert(isNormalSpeechText(text));
    assert(isJapaneseEnough(text), 'no silent language skips');
    assert(codepoints(text) <= 400);
    if (!small) assert(japanese(text) >= 4, 'a short natural clause needs a neighbor');
    assert(els.length > 0);
    for (const el of els) {
      assert(f.nodes.includes(el));
      assert.notEqual(el.dataset.readerAnnotation, 'true');
      if (!seen.includes(el)) seen.push(el);
    }
    assert(!text.includes(p.title));
  }
  assert.deepEqual(
    seen,
    f.nodes.filter((el) => el.dataset.readerAnnotation !== 'true'),
  );
  return Array.from(req.sentences, (x) => x.text);
}
async function closed(p) {
  const { session } = await mount(p);
  assert.equal(session.reads.length, 0, 'refuse before first phrase');
  const state = session.api.reader.state(p);
  assert(state.failed);
  assert.equal(state.silent, 'recording-missing');
  assert(state.line);
  assert(!state.active);
  assert.equal(state.total, 0);
}

assert.equal(
  hash(read('scripts/ci/voice-reader-order.node.mjs')),
  '9e666735983004e8d5e4d0cfea086445f08ba08c7e34e5e858d52be84ac72d90',
);
test('ordinary Arabic-number headings beginning a Japanese section are not Internet domains', async () => {
  const rows = ['1.開催概要', '２．募集の仕組みを紹介します。', '3.開催場所と日程です。'];
  for (const source of ['env.go.jp', 'mhlw.go.jp', 'mext.go.jp', 'mext.go.jp/sports']) {
    const p = article(rows, { source });
    assert.deepEqual(checkPlan(await mount(p), p), rows);
  }
});
test('a short wholly non-Japanese source line must not ride neighboring body sentences', async () => {
  for (const row of ['AI。', 'BC', '【CD】', 'XYZ:', '（TEST）']) {
    await closed(
      article(
        ['前の文は日本語だけで構成されています。', row, '次の文も普通の日本語で書かれています。'],
        { source: 'ja.wikinews' },
      ),
    );
  }
});
test('a standalone section divider keeps its source node and punctuation with no invented text or extra mutter', async () => {
  const rows = ['明日は天候が回復する見込みです。', '＊', '朝から旅行の準備をしました。'];
  const p = article(rows, { source: 'aozorabunko-clean' });
  const f = await mount(p),
    got = checkPlan(f, p);
  assert.equal(got.length, 2);
  assert.deepEqual(got, [rows[0] + ' ＊', rows[2]]);
  assert.deepEqual(Array.from(f.session.reads[0].sentences[0].els), f.nodes.slice(0, 2));
});
test('mixed brackets, an interior single Japanese glyph and the trailing end remain; a domain is still refused', async () => {
  const title = '（1）申請 ABCDEFGHIJKLM&NOPQRSTUVW（対象は地域住民の皆様1年2月STANDARD3日）';
  const neighbor = '申し込みについては担当する機関に確認してから丁寧に書類を作成してください。';
  assert(!isJapaneseEnough(title) && isJapaneseEnough(title + ' ' + neighbor));
  const p = article([title, neighbor], { source: 'mhlw.go.jp' });
  assert.deepEqual(checkPlan(await mount(p), p), [title + ' ' + neighbor]);
  for (const address of [
    '連絡はexample.invalidへ。',
    '詳しくは広報.example.jpをご確認ください。',
    '日本語の例は例え.テストです。',
  ]) {
    await closed(article(['公開情報を確認します。', address]));
  }
});
