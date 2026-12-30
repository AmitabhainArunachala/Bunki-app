// Synthetic rows through the actual family, sentence, grammar and particle renderers and the voice rule.
// No browser, credentials, learner records, service, direct DOM input, or sound.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
const root = resolve('prototypes/corridor');
const code = (path) => readFileSync(resolve(root, path), 'utf8');
const mod = (path) => import(pathToFileURL(resolve(root, path)));
const voice = await mod('modules/voice-layer.mjs');
const { voiceKeyOf } = await mod('modules/voice-seam.mjs');
const { shownAttribution } = await mod('modules/article-source.mjs');
const { calendarExcerpt } = await mod('modules/calendar-context.mjs');
const { calendarSlots, calendarView } = await mod('modules/calendar-display.mjs');
const src = code('corridor.js'),
  worlds = code('modules/worlds.mjs'),
  words = code('modules/word-entry.mjs');
const audio = code('modules/voice-layer.mjs');
function span(source, start, end) {
  const i = source.indexOf(start),
    j = source.indexOf(end, i + start.length);
  assert(i >= 0 && j > i, 'source region ' + start);
  return source.slice(i, j);
}
const fun = (source, name) => span(source, 'function ' + name + '(', '\n}\n') + '\n}';
const noop = () => {},
  txt = (text) => ({ nodeType: 3, textContent: text, nodeValue: text });
const dataKey = (s) => s.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
function el(tag, cls = '', ...initial) {
  const attrs = new Map();
  const e = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    id: '',
    className: cls,
    dataset: {},
    childNodes: [],
    hidden: false,
    isConnected: true,
    classList: { contains: (k) => e.className.split(/\s+/).includes(k) },
    addEventListener: noop,
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute: (k) =>
      attrs.get(k) ??
      (k === 'id' ? e.id : k.startsWith('data-') ? e.dataset[dataKey(k)] : null) ??
      null,
    hasAttribute: (k) => e.getAttribute(k) !== null,
    append(...kids) {
      for (let k of kids) {
        if (k?.nodeType === 11) {
          e.append(...k.childNodes);
          continue;
        }
        if (typeof k === 'string') k = txt(k);
        k.parentElement = e;
        e.childNodes.push(k);
      }
    },
    replaceChildren(...kids) {
      e.childNodes = [];
      e.append(...kids);
    },
    replaceChild(next, prev) {
      const i = e.childNodes.indexOf(prev);
      assert(i >= 0);
      next.parentElement = e;
      e.childNodes[i] = next;
    },
    get children() {
      return e.childNodes.filter((k) => k.nodeType === 1);
    },
    get firstChild() {
      return e.childNodes[0] || null;
    },
    get previousSibling() {
      const siblings = e.parentElement?.childNodes;
      return siblings?.[siblings.indexOf(e) - 1] || null;
    },
    prepend(...nodes) {
      for (const n of nodes) {
        const siblings = n.parentElement.childNodes;
        const i = siblings.indexOf(n);
        assert(i >= 0);
        siblings.splice(i, 1);
        n.parentElement = e;
      }
      e.childNodes.unshift(...nodes);
    },
    get lastChild() {
      return e.childNodes.at(-1);
    },
    get textContent() {
      return e.childNodes.map((k) => k.textContent).join('');
    },
    set textContent(s) {
      e.replaceChildren(String(s));
    },
    matches(query) {
      return query.split(',').some((raw) => {
        let q = raw.trim();
        if (q.includes('>')) {
          const i = q.lastIndexOf('>');
          if (!e.parentElement?.matches(q.slice(0, i))) return false;
          q = q.slice(i + 1).trim();
        }
        for (const m of q.matchAll(/:not\(([^)]+)\)/gu)) if (e.matches(m[1])) return false;
        q = q.replace(/:not\([^)]+\)/gu, '');
        for (const m of q.matchAll(/\[([\w-]+)(?:(\^=|\*=|=)["']?([^'"\]]*)["']?)?\]/gu)) {
          const value = e.getAttribute(m[1]);
          if (
            value == null ||
            (m[2] === '^=' && !value.startsWith(m[3])) ||
            (m[2] === '*=' && !value.includes(m[3])) ||
            (m[2] === '=' && value !== m[3])
          )
            return false;
        }
        q = q.replace(/\[[^\]]+\]/gu, '');
        if (q.startsWith('#')) return e.id === q.slice(1);
        const [name, ...names] = q.split('.');
        return (
          (!name || name.toUpperCase() === e.tagName) && names.every((k) => e.classList.contains(k))
        );
      });
    },
    closest(q) {
      for (let t = e; t; t = t.parentElement) if (t.matches(q)) return t;
      return null;
    },
    querySelectorAll(q) {
      return e.childNodes.flatMap((k) =>
        k.nodeType === 1 ? [...(k.matches(q) ? [k] : []), ...k.querySelectorAll(q)] : [],
      );
    },
    querySelector(q) {
      return e.querySelectorAll(q)[0] || null;
    },
  };
  e.append(...initial);
  return e;
}
const document = {
  createTextNode: txt,
  createElement: (tag) => el(tag),
  createDocumentFragment: () => Object.assign(el('fragment'), { nodeType: 11 }),
};
const line = '今日は森へ行く。';
const tokens = [
  { s: '今日は' },
  { s: '森', r: 'もり', b: '森', c: true },
  { s: 'へ行く' },
  { s: '。' },
];
const sheet = (t) => Object.assign(el('section'), { id: 'sheet', dataset: { node: t } });
const example = {
  word: { id: '森', reading: 'もり' },
  reference: { id: 'synthetic' },
  tokenIndex: 1,
  rawRow: [tokens.map((t) => [t.s])],
  english: 'English',
  sourceAttribution: { attribution: '出典', url: '#' },
  exposures: [],
};
const grammar = {
  id: 'demo',
  p: '〜まで',
  ex: [{ ja: line, en: 'English' }],
  lv: 'N2',
  mJa: '範囲',
  mEn: 'limit',
  form: '語',
};
const particle = {
  id: 'to',
  p: 'へ',
  r: 'え',
  role: 'destination',
  roleJa: '方向',
  exp: '方向',
  ex: [{ ja: line, en: 'English' }],
};
const S = { dials: { furigana: 2 }, stack: [] },
  mounts = new Map();
const body = [
  fun(src, 'rubyNode'),
  fun(words, 'wordRow'),
  fun(src, 'calendarPlanForSentence'),
  fun(src, 'renderSentenceTokens'),
  fun(worlds, 'kanjiFamilyControlId'),
  fun(src, 'renderFamilyExampleNode'),
  fun(src, 'articleEnglish'),
  fun(worlds, 'sentenceSource'),
  fun(worlds, 'renderSentenceWords'),
  fun(worlds, 'sentenceEnding'),
  fun(worlds, 'renderSentenceEnding'),
  fun(worlds, 'renderSentenceNode'),
  fun(worlds, 'sentenceDoor'),
  span(worlds, 'const PAGE_PAIRS =', 'function comparisonDoors('),
  fun(worlds, 'comparisonDoors'),
  fun(worlds, 'renderGrammarNode'),
  fun(worlds, 'renderParticleNode'),
  span(audio, 'const sheetNode =', 'function makeMark('),
  '({renderFamilyExampleNode,renderSentenceNode,renderSentenceTokens,renderGrammarNode,renderParticleNode,sentenceDoor,RULES})',
].join('\n');
const model = runInNewContext(body, {
  ...voice,
  sentenceExpression: (await mod('modules/word-guide.mjs')).sentenceExpression,
  pageLightDoor: () => null,
  voiceKeyOf,
  shownAttribution,
  calendarExcerpt,
  calendarSlots,
  calendarView,
  S,
  D: { passages: [] },
  document,
  el,
  tx: (ja) => ja,
  doc: {},
  host: { view: () => 'sheet' },
  manualPassage: true,
  withEn: (x) => x,
  bi: () => true,
  secEyebrow: (x) => x,
  // The surrounding entry should not become part of the voice plan.
  readingToken: (t) => t,
  tokenReading: (t) => t.r,
  readerTokenLead: (t) => (t.b === '森' ? 'forest' : ''),
  PARTICLES: [particle],
  GRAMMARS: () => [grammar],
  creditSources: noop,
  exampleCredits: () => [],
  kanjiFamilyMounts: mounts,
  kanjiFamilyResolveExample: () => example,
  renderKanjiFamilyDisclosure(section, _, __, paint) {
    paint(section);
  },
  markTeFormAuxiliaries: noop,
  markSenseContext: noop,
  phoneticAnnotationIndices: () => new Set(),
  appendTextRuns: (parent, text) => parent.append(text),
  displayPairs: (t) => [{ t: t.s, r: t.r }],
  wireReaderWordMenu: noop,
  installProseWordRoving: noop,
});
const rule = model.RULES.find((x) => x.id === 'example');
assert(rule && rule.find.includes('p.sent-reader'));
function verify(p, words = line, key = 'word:sentence') {
  const plan = rule.read(p);
  assert.equal(plan.voiceKey, key);
  assert.equal(plan.sentences.map((s) => s.text).join(''), words);
}
function family() {
  const panel = sheet('sent:synthetic'),
    node = { familyExample: {} };
  S.stack = [node];
  model.renderFamilyExampleNode(panel, node);
  const section = panel.querySelector('section');
  assert.equal(section.dataset.kanjiFamilySurface, 'example');
  mounts.get(section)();
  const p = section.querySelector('p.sent-reader'),
    chip = p.querySelector('button.chip');
  assert.equal(p.textContent, line);
  assert.match(chip.id, /^family-.+-token-1$/u);
  assert.equal(chip.textContent, '森');
  return { panel, section, p, chip };
}
function ancillary(p) {
  const action = el('button', 'chip', '保存');
  action.id = 'family-note-save';
  const unrelated = el('button', 'other', '次へ');
  unrelated.id = 'family-ref-token-1';
  const hidden = el('span', 'hint', '非表示');
  hidden.hidden = true;
  const letter = el('span', 'visually-hidden', '余計');
  p.append(action, unrelated, hidden, letter, model.sentenceDoor({ tokens }, '森'));
}
test('the authored family target contributes its own surface exactly once', () => {
  const { p } = family();
  verify(p);
});
test('family target stays present among ancillary controls, never their labels', () => {
  const { p } = family();
  ancillary(p);
  verify(p);
});
test('the chip outside an example disclosure grants no exception', () => {
  const { p, section } = family();
  delete section.dataset.kanjiFamilySurface;
  verify(p, '今日はへ行く。');
});
test('never substitute a hidden, aria-hidden or ordinary button for the printed family token', () => {
  for (const mutate of [
    (b) => (b.hidden = true),
    (b) => b.setAttribute('aria-hidden', 'true'),
    (b) => (b.id = 'family-source-open'),
    (b) => (b.className = 'chip-more'),
  ]) {
    const { p, chip } = family();
    mutate(chip);
    verify(p, '今日はへ行く。');
  }
});
test('a plain sentence keeps the live word and excludes rt, help, door controls and translations', () => {
  const panel = sheet('sent:ordinary');
  model.renderSentenceNode(panel, { target: '森', tokens, en: '英語' });
  assert.match(panel.querySelector('.sent-words').textContent, /forest/u);
  const p = panel.querySelector('p.sent-reader');
  assert.equal(p.querySelector('rt').textContent, 'もり');
  ancillary(p);
  verify(p);
});
test('a final predicate wraps together with no missing, reordered or duplicated words in the voice plan', () => {
  const panel = sheet('sent:ordinary');
  const phrase = [
    { s: '森', b: '森', r: 'もり', p: '名詞', c: true },
    { s: 'へ', b: 'へ', p: '助詞' },
    { s: '行き', b: '行く', p: '動詞' },
    { s: 'ます', b: 'ます', p: '助動詞' },
    { s: 'か', b: 'か', p: '助詞' },
    { s: '。', p: '補助記号' },
  ];
  model.renderSentenceNode(panel, {
    target: '森',
    tokens: phrase,
    en: 'Will you go to the forest?',
  });
  const p = panel.querySelector('p.sent-reader');
  assert.deepEqual(
    p.querySelectorAll('.sentence-tok').map((t) => t.dataset.proseLabel),
    ['森', 'へ', '行き', 'ます', 'か'],
  );
  assert.equal(p.lastChild.textContent, '行きますか。');
  verify(p, '森へ行きますか。');
});
test('a standard example retains the sealed surface, never the sentence-door label', () => {
  const panel = sheet('word:森'),
    p = el('p', 'example-ja');
  panel.append(el('div', 'example', p));
  model.renderSentenceTokens(p, tokens, { targetId: '森' });
  assert.equal(p.querySelector('.example-hit').textContent, '森');
  ancillary(p);
  verify(p, line, 'word:森');
});
test('the grammar renderer binds the complete example to the printed headword', () => {
  const panel = sheet('grammar:demo');
  model.renderGrammarNode(panel, grammar);
  const p = panel.querySelector('p.example-ja');
  ancillary(p);
  verify(p, line, 'word:〜まで');
});
test('the particle renderer binds the complete example to the printed particle, without reading UI', () => {
  const panel = sheet('particle:to');
  model.renderParticleNode(panel, particle);
  const p = panel.querySelector('p.example-ja');
  ancillary(p);
  verify(p, line, 'word:へ');
});
test('the mini sentence pane reads the marked consecutive tokens once and keeps the active article key', () => {
  const pane = el('div');
  pane.id = 'mini-sentence-pane';
  const sentence = { p: { tokens }, start: 0, end: tokens.length, index: 1 };
  const mini =
    span(src, "const full = el('p', 'mini-sentence-full');", 'pane.append(full);') +
    '\npane.append(full);';
  runInNewContext(mini, { document, pane, el, sentence, sourceEnd: 2 });
  const p = pane.querySelector('p.mini-sentence-full');
  assert.equal(p.querySelector('mark').textContent, '森へ行く');
  p.dataset.sourceId = 'fixture-article';
  ancillary(p);
  const plan = model.RULES.find((x) => x.id === 'box-sentence').read(p);
  assert.equal(plan.voiceKey, 'article:fixture-article');
  assert.equal(plan.sentences.map((x) => x.text).join(''), line);
});
test('an authored source quote excludes child buttons and hidden speech notes', () => {
  const panel = sheet('word:森'),
    p = el('p', 'teacher-source-quote', line);
  panel.append(p);
  ancillary(p);
  p.append(el('span', 'say-note', '別件'));
  verify(p, line, 'word:森');
});
test('the disclosure target remains readable if the same term appears twice', () => {
  const orig = example.rawRow;
  example.rawRow = [[['森の'], ['森'], ['を歩く。']]];
  try {
    const panel = sheet('sent:synthetic'),
      node = { familyExample: {} };
    S.stack = [node];
    model.renderFamilyExampleNode(panel, node);
    const section = panel.querySelector('section');
    mounts.get(section)();
    const p = section.querySelector('p.sent-reader');
    assert.equal(p.textContent, '森の森を歩く。');
    verify(p, '森の森を歩く。');
  } finally {
    example.rawRow = orig;
  }
});
