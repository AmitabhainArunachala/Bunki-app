// Run in the coordinator's projected BT, or set BUNKI_SOURCE to that tree.
// This judge uses fabricated records and a synthetic two-way sky. No storage or browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const path = (name) =>
  resolve(process.env.BUNKI_SOURCE || process.cwd(), 'prototypes/corridor', name);
const source = (name) => readFileSync(path(name), 'utf8');
const lib = (name) => import(pathToFileURL(path('living-world/' + name)).href);
const {
  resolveLivingEntry,
  resolveSheetWord,
  carrySkyWord,
  inspectLetter,
  cardIdentity,
  acceptedReadings,
} = await lib('lw-data.mjs');
const { wordImpression, strokeReader } = await lib('lw-strokes.mjs');
function standalone(file, name, indent) {
  const text = source(file);
  const start = text.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  const end = text.indexOf('\n' + indent + '}', start);
  assert.ok(end > start, name);
  return vm.runInNewContext('(' + text.slice(start, end + indent.length + 2) + ')');
}
const stamp = standalone('sky/star6/sky-web.js', 'skyWordPrint', '  ');
function makeSky() {
  const v = {
    wi: 0,
    letter: 0,
    capA: 1,
    a: 1,
    lay: {
      wi: 0,
      text: '英語',
      glyphs: [
        { k: 1, ch: '英', x: 94 },
        { k: 0, ch: '語', x: 166 },
      ],
      W: 320,
      H: 640,
      G: 64,
      wy: 157,
      rd: { kind: 'split', whole: 'えいご' },
    },
  };
  const W = {
    lens: 'star',
    star: { ok: true, wv: v, words: [[0], [0]] },
    D: { words: [['英語', 'unused', '', null, [1, 0]]], kanji: [['語'], ['英']] },
  };
  const S = { W: 320, H: 640, reduced: false };
  const sky = { left: 4, top: 2, width: 320, height: 640 };
  const wrap = {
    getBoundingClientRect() {
      return sky;
    },
  };
  return { S, W, v, sky, wrap };
}
function synthetic(term = '英語', reading = 'えいご') {
  const hits = [];
  const all = [...new Set([...term, '語', '英', '水'].filter((c) => /^\p{Script=Han}$/u.test(c)))];
  const kanji = Object.fromEntries(
    all.map((ch, i) => [
      ch,
      {
        on: [i ? 'カ' : 'キ'],
        kun: [],
        st: 3,
        rad: i + 1,
        radChar: ch,
        m: 'gloss ' + i,
      },
    ]),
  );
  const host = {
    getKanji: (ch) => kanji[ch],
    getStrokes: (ch) => (kanji[ch] ? ['M5 8h7', 'M10 5v4', 'M3 4h' + kanji[ch].rad] : []),
    getWord: (text) => (text === term ? { word: term, reading, meaning: 'a whole meaning' } : null),
    findExamples: () => (hits.push('examples'), []),
    findReadingDistractors: () => (hits.push('distractors'), ['あ', 'い']),
  };
  return {
    host,
    hits,
    entry: resolveLivingEntry(term, host),
    source: { term, reading, letters: all, origin: all[0] },
  };
}
test('the touch may be kanji number zero and may be the second letter', () => {
  const { S, W, v } = makeSky();
  const printed = stamp(S, W, v);
  assert.equal(printed.origin, '語');
  assert.deepEqual([...printed.letters], ['英', '語']);
  assert.equal(printed.reading, 'えいご');
  assert.equal(stamp(S, W, { ...v }), null);
  assert.equal(stamp({ ...S, paused: true }, W, v), null);
  assert.equal(stamp({ ...S, dead: true }, W, v), null);
  assert.equal(stamp(S, { ...W, lens: 'mean' }, v), null);
  v.capA = 0.3;
  assert.equal(stamp(S, W, v), null);
});
test('both postings, exact glyph and exact spelling are required', () => {
  for (const corrupt of [
    ({ W }) => W.star.words[0].splice(0),
    ({ W }) => W.D.words[0][4].pop(),
    ({ W }) => (W.D.kanji[0][0] = '話'),
    ({ v }) => (v.lay.text = '仏語'),
    ({ v }) => (v.lay.glyphs[1].ch = '話'),
  ]) {
    const s = makeSky();
    corrupt(s);
    const printed = stamp(s.S, s.W, s.v);
    assert.equal(printed.origin, '');
    assert.equal(printed.letters.includes('語'), false);
  }
});
test('try English, return to its last glyph, retain the same word and no additional corpus scans', () => {
  const f = synthetic(),
    s = makeSky();
  const base = f.entry,
    route = stamp(s.S, s.W, s.v);
  assert.equal(
    base.primaryKanji,
    '英',
    'negative control reproduces the old spelling-only handoff',
  );
  const chosen = carrySkyWord(base, route, f.host);
  assert.equal(chosen.primaryKanji, '語');
  assert.equal(chosen.kanjiSpec.char, '語');
  assert.deepEqual(chosen.kanjiSpec.strokes, f.host.getStrokes('語'));
  assert.equal(chosen.wordSpec.slotBefore, '英');
  assert.equal(chosen.wordSpec.slotAfter, '');
  assert.equal(chosen.familyChars[0], '語');
  assert.equal(chosen.radical.char, f.host.getKanji('語').radChar);
  assert.equal(chosen.wordSpec.primaryKanji, '語');
  assert.equal(chosen.sheetWord, undefined);
  assert.equal(inspectLetter(chosen, '水', f.host), chosen);
  const other = inspectLetter(chosen, '英', f.host);
  assert.equal(other.primaryKanji, '英');
  assert.equal(other.wordSpec.slotAfter, '語');
  assert.equal(other.wordSpec.slotBefore, '');
  const again = inspectLetter(other, '語', f.host);
  assert.notEqual(again, other);
  assert.deepEqual(again, chosen);
  for (const e of [chosen, other, again]) {
    assert.deepEqual(cardIdentity(e), { kind: 'word', id: '英語' });
    assert.deepEqual(acceptedReadings(e), ['えいご']);
    for (const prop of ['distractors', 'warmPassage', 'coldPassage', 'reading', 'word', 'meaning'])
      assert.equal(e.wordSpec[prop], base.wordSpec[prop]);
  }
  // Since c450793f7 (17 Dec, "Use four distinct reading choices, keep typed answers and fall back to an
  // assisted hint") resolving an entry no longer scans for reading distractors: the lesson picks its own
  // choices. Resolution scans the examples once; carrying or inspecting a letter adds no scan.
  assert.deepEqual(f.hits, ['examples']);
  assert.equal(base.primaryKanji, '英');
  assert.equal(base.skyLetters, undefined);
});
test('mixed kana, a first or middle occurrence, repeated letters and an astral code point', () => {
  for (const [term, reading, origin, before, after] of [
    ['彼女', 'かのじょ', '女', '彼', ''],
    ['女性', 'じょせい', '女', '', '性'],
    ['お土産', 'おみやげ', '土', 'お', '産'],
    ['取り戻す', 'とりもどす', '戻', '取り', 'す'],
    ['日日', 'にちにち', '日', '', '日'],
    ['𠮷野', 'よしの', '𠮷', '', '野'],
    ['東𠮷野', 'ひがしよしの', '𠮷', '東', '野'],
  ]) {
    const { entry, host, source } = synthetic(term, reading);
    const choice = carrySkyWord(entry, { ...source, origin }, host);
    assert.equal(choice.primaryKanji, origin);
    assert.deepEqual(choice.skyLetters, [...new Set([...term].filter((c) => host.getKanji(c)))]);
    assert.equal(choice.wordSpec.slotBefore, before);
    assert.equal(choice.wordSpec.slotAfter, after);
    assert.equal(choice.reading, reading);
    assert.equal(choice.wordSpec.slotBefore + origin + choice.wordSpec.slotAfter, term);
  }
});
test('no reading invention, canonical record substitution or reassignment of authored or sheet scenes', () => {
  const { entry, host, source } = synthetic();
  const choose = { ...source, origin: '語' };
  for (const change of [
    { reading: '' },
    { term: '仏語' },
    { reading: 'えい' },
    { letters: ['英'] },
    { origin: '水' },
    { origin: '英語' },
    { origin: '々' },
    { letters: null },
    { reading: 4 },
  ]) {
    assert.equal(carrySkyWord(entry, { ...choose, ...change }, host), entry);
  }
  assert.equal(
    carrySkyWord(entry, choose, {
      ...host,
      getWord: () => ({ word: '裏', reading: entry.reading }),
    }),
    entry,
  );
  assert.equal(
    carrySkyWord(entry, choose, { ...host, getWord: () => ({ word: '英語', reading: 'えい' }) }),
    entry,
  );
  assert.equal(
    carrySkyWord(entry, choose, { ...host, getKanji: (ch) => ch === '英' && host.getKanji(ch) }),
    entry,
  );
  assert.equal(carrySkyWord(entry, { ...choose, reading: 'エイゴ' }, host).primaryKanji, '語');
  const scene = resolveLivingEntry('組織', host);
  assert.equal(
    carrySkyWord(
      scene,
      { term: '組織', reading: 'そしき', letters: ['組', '織'], origin: '組' },
      host,
    ),
    scene,
  );
  const deep = resolveSheetWord(
    entry.term,
    {
      id: 'test',
      term: entry.term,
      reading: entry.reading,
      meaning: 'lexeme',
      identity: { kind: 'seq' },
    },
    host,
  );
  assert.equal(carrySkyWord(deep, choose, host), deep);
  const uncued = resolveLivingEntry('英語', { ...host, getWord: () => null });
  assert.equal(carrySkyWord(uncued, choose, host), uncued);
  assert.deepEqual(acceptedReadings(uncued), []);
  const single = resolveLivingEntry('語', host);
  assert.equal(carrySkyWord(single, choose, host), single);
});

class El {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.children = [];
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  append(...nodes) {
    for (const n of nodes) {
      n.parentNode = this;
      this.children.push(n);
    }
  }
  replaceChildren(...nodes) {
    for (const n of this.children) n.parentNode = null;
    this.children = [];
    this.append(...nodes);
  }
  addEventListener(k, fn) {
    this[k] = fn;
  }
  getTotalLength() {
    return 10;
  }
  getPointAtLength(n) {
    return { x: n, y: n };
  }
}
test('a scrub, reversal, Whole, detached reader and corrupt path', () => {
  const original = globalThis.document;
  globalThis.document = { createElement: (t) => new El(t), createElementNS: (_, t) => new El(t) };
  try {
    const paths = ['M0 0h4', 'M2 1h3', 'M1 2v4'];
    assert.equal(wordImpression([]), null);
    assert.equal(wordImpression(['M10 2<script>']), null);
    const miniature = wordImpression(paths);
    assert.deepEqual(
      miniature.field.children.slice(0, -1).map((p) => p.attrs.d),
      paths,
    );
    const live = miniature.field.children.at(-1);
    const mount = new El('div');
    const reader = strokeReader(mount, '語', paths, null, 2.25, miniature.paint);
    const [label, range, whole] = mount.children[1].children;
    assert.equal(live.attrs.d, paths[2]);
    assert.equal(live.attrs['stroke-dasharray'], '0.25 1');
    range.valueAsNumber = 1.5;
    range.input();
    assert.equal(reader.value(), 1.5);
    assert.equal(live.attrs.d, paths[1]);
    assert.equal(live.attrs['stroke-dasharray'], '0.5 1');
    whole.click();
    assert.equal(live.attrs.visibility, 'hidden');
    assert.equal(reader.value(), 0);
    range.valueAsNumber = 3;
    range.input();
    assert.equal(live.attrs.d, paths[2]);
    assert.equal(live.attrs.visibility, 'visible');
    mount.replaceChildren();
    range.valueAsNumber = 1;
    range.input();
    assert.equal(live.attrs.d, paths[2]);
    assert.equal(label.textContent, 'Stroke 1 of 3');
  } finally {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  }
});
