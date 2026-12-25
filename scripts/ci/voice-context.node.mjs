/* global queueMicrotask, setImmediate */
// Context-dense uses its own sheet and a hidden real target as a sizing element. Test the
// actual renderer and voice installer against the locked, synthetic-seam Node contract.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
const read = (p) => readFileSync(p, 'utf8');
const digest = (s) => createHash('sha256').update(s).digest('hex');
const prefix = 'prototypes/corridor/';
const code = (p) => read(prefix + p),
  load = (p) => import(pathToFileURL(resolve(prefix + p)));
const voice = code('modules/voice-layer.mjs'),
  mount = code('decks/context-dense/mount.js');
const deckBytes = code('decks/context-dense/deck.json');
assert.equal(digest(deckBytes), 'dee6dc16df1e53e6ad500c04f2ae4d155d468a7fb4bbb2a53c3d3d4115f0333d');
const deck = JSON.parse(deckBytes);
const { paragraphOf, validateDeck, codePoints } = await load('decks/context-dense/engine.js');
const { cardVoiceKey, japaneseSentences } = await load('modules/voice-layer.mjs');
const { selectionClosed } = await load('modules/read-selection.mjs');
const selected = (node) => ({
  startContainer: node,
  endContainer: node,
  commonAncestorContainer: node,
});
const fixture = read('scripts/ci/voice-passage.node.mjs');
assert.equal(digest(fixture), '5a9af9b05d2d0c76cef3c2146d98bbbb8c952b36fc516d1c92e10239a8edaa60');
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
const txt = (v) => {
  const node = { nodeType: 3, nodeValue: v, textContent: v };
  node.replaceWith = (...nodes) => {
    const parent = node.parentNode,
      at = parent.childNodes.indexOf(node);
    parent.childNodes.splice(at, 1);
    nodes.forEach((one, i) => parent.attach(one, at + i));
  };
  return node;
};
function element(tag) {
  const a = new Map(),
    classSet = () => new Set(el.className.split(/\s+/).filter(Boolean));
  const el = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    dataset: {},
    className: '',
    isConnected: true,
    hidden: false,
    childNodes: [],
    classList: {
      contains: (c) => classSet().has(c),
      add: (c) => {
        el.className = [...classSet().add(c)].join(' ');
      },
    },
    setAttribute: (k, v) => a.set(k, String(v)),
    getAttribute: (k) => a.get(k) ?? null,
    hasAttribute: (k) => a.has(k),
    get textContent() {
      return el.childNodes.map((k) => k.textContent).join('');
    },
    set textContent(s) {
      el.childNodes = [];
      el.append(txt(s));
    },
    attach(node, offset) {
      if (typeof node === 'string') node = txt(node);
      if (node.nodeType === 11) {
        node.childNodes.forEach((kid, i) => el.attach(kid, offset + i));
        return;
      }
      node.parentNode = node.parentElement = el;
      el.childNodes.splice(offset, 0, node);
    },
    append(...nodes) {
      for (const node of nodes) el.attach(node, el.childNodes.length);
    },
    prepend(node) {
      el.attach(node, 0);
    },
    before(node) {
      el.parentNode.attach(node, el.parentNode.childNodes.indexOf(el));
    },
    after(node) {
      el.parentNode.attach(node, el.parentNode.childNodes.indexOf(el) + 1);
    },
    get previousElementSibling() {
      return el.parentNode?.childNodes
        .slice(0, el.parentNode.childNodes.indexOf(el))
        .filter((k) => k.nodeType === 1)
        .at(-1);
    },
    get nextElementSibling() {
      return el.parentNode?.childNodes
        .slice(el.parentNode.childNodes.indexOf(el) + 1)
        .find((k) => k.nodeType === 1);
    },
    contains: (k) => el === k || el.childNodes.some((c) => c === k || c.contains?.(k)),
    matches(selector) {
      return selector.split(',').some((s) => {
        let q = s.trim().replace(/^:scope\s*>\s*/, '');
        if (!q || q.includes(':not(')) return false;
        const rule = q.split(/\s*>\s*|\s+/),
          last = rule.pop();
        let cur = el.parentElement;
        for (const outer of rule.reverse()) {
          cur = cur?.closest?.(outer);
          if (!cur) return false;
          cur = cur.parentElement;
        }
        if (last.includes('[inert]') && !el.hasAttribute('inert')) return false;
        const attrs = [...last.matchAll(/\[data-([\w-]+)(?:=["']?([^'"\]]+)["']?)?\]/g)];
        for (const [, field, value] of attrs) {
          const raw = el.dataset[field.replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
          if (raw == null || (value && value !== raw)) return false;
        }
        const [name, ...classes] = last.replace(/\[[^\]]+\]/g, '').split('.');
        return (
          (!name || name.toUpperCase() === el.tagName) &&
          classes.every((c) => el.classList.contains(c))
        );
      });
    },
    closest: (q) => (el.matches(q) ? el : (el.parentElement?.closest?.(q) ?? null)),
    querySelectorAll(q) {
      return el.childNodes.flatMap((c) =>
        c.nodeType === 1
          ? [...(c.matches?.(q) ? [c] : []), ...(c.querySelectorAll?.(q) ?? [])]
          : [],
      );
    },
    querySelector(q) {
      return el.querySelectorAll(q)[0] ?? null;
    },
  };
  return el;
}
const document = {
  createElement: element,
  createTextNode: txt,
  createDocumentFragment: () => Object.assign(element('fragment'), { nodeType: 11 }),
};
const { sheet, h, readingsOf, layReadings } = runInNewContext(
  [
    part(mount, 'function h(tag,', 'function button('),
    part(mount, 'function readingsOf(card)', 'function showAnswer('),
    '({sheet,h,readingsOf,layReadings})',
  ].join('\n'),
  {
    paragraphOf,
    codePoints,
    document,
    t: (ja, en) => en || ja,
    answered: null,
    fullRuby: JSON.parse(code('decks/context-dense/ruby.json')).cards,
    deckWords: new Set(deck.cards.map((card) => card.target)),
    lexicon: [...deck.cards].sort(
      (a, b) => b.target.length - a.target.length || a.id.localeCompare(b.id),
    ),
  },
);
function render(card, revealed) {
  const { wrap, column } = sheet(card, revealed, false, 2);
  if (revealed)
    column.append(
      h('p', 'cd-readings', readingsOf(card).join('・')),
      h('p', 'cd-gloss', '説明だけです。'),
    );
  const line = column.querySelector(revealed ? '.cd-backline' : '.cd-front');
  assert(line);
  if (revealed) layReadings(line, card);
  const root = h('section', 'cd-room');
  root.dataset.deck = deck.id;
  root.append(wrap);
  const marks = () =>
    [
      ...column.childNodes,
      ...line.childNodes,
      ...(column.querySelector('.cd-readings')?.childNodes || []),
      ...wrap.childNodes,
    ].filter((n) => n.nodeType === 1 && n.classList?.contains('voice-say'));
  return { line, root, wrap, column, marks };
}
async function mounted(manualPassage = true) {
  const session = rehearse({ manualPassage });
  await session.flush();
  return (card, revealed) => {
    const f = render(card, revealed),
      n = session.reads.length;
    session.doc.querySelectorAll = (q) => (q.includes('.cd-') ? f.root.querySelectorAll(q) : []);
    session.api.mount(session.doc);
    session.api.mount(session.doc);
    assert.equal(session.reads.length, n, 'no automatic read');
    assert.equal(session.warms.length, 0, 'no prefetch');
    return { ...f, session };
  };
}
const expectedKey = (card) =>
  cardVoiceKey({
    nodeType: 1,
    closest: () => ({
      classList: { contains: () => false },
      dataset: { voiceCard: 'context-dense.' + card.id },
    }),
  });
const play = (f, name, expected) => {
  const marks = f.marks().filter((m) => m.dataset.voiceSay === name);
  assert.equal(marks.length, 1, 'one accessible ' + name + ' on this face');
  const btn = marks[0];
  assert.equal(btn.tagName, 'BUTTON');
  assert.equal(btn.type, 'button');
  assert(!btn.hidden && !btn.disabled);
  assert.notEqual(btn.getAttribute('aria-hidden'), 'true');
  assert(btn.getAttribute('aria-label'));
  assert(btn.title);
  if (name === 'context-passage')
    assert.equal(btn.getAttribute('aria-label'), 'Listen to the whole passage');
  const n = f.session.reads.length;
  btn.click();
  assert.equal(f.session.reads.length, n + 1);
  const req = f.session.reads.at(-1);
  assert.equal(req.press, true);
  const pieces = Array.from(req.sentences, (x) => x.text);
  assert.deepEqual(
    pieces,
    japaneseSentences(expected).map((x) => x.text),
    'exact ordered visible pieces including punctuation',
  );
  assert.equal(pieces.join(''), expected, 'all printed Japanese, exactly once');
  return req.voiceKey;
};
test('a printed passage falls quiet while a covering sheet owns the screen', async () => {
  const show = await mounted(),
    card = deck.cards[0],
    f = show(card, false);
  const passage = f.marks().find((m) => m.dataset.voiceSay === 'context-passage');
  assert(passage);
  assert.equal(passage.closest('[inert]'), null);
  f.root.setAttribute('inert', '');
  assert.equal(passage.closest('[inert]'), f.root);
  const before = f.session.reads.length;
  passage.click();
  assert.equal(f.session.reads.length, before);
});
test('every original Context card passes the deck check and the gap suppresses one exact span', () => {
  assert.equal(deck.cards.length, 323);
  assert.equal(validateDeck(deck).length, 0);
  for (const c of deck.cards) {
    assert.equal(paragraphOf(c).split(c.target).length, 2);
    assert(!c.id.includes(c.target));
  }
});
test('Context questions offer no Listen button on a selection, through the gap and sizing text', async () => {
  const show = await mounted();
  for (const c of deck.cards) {
    const f = show(c, false),
      ctx = f.session.selection.context();
    const gap = f.line.querySelector('.cd-gap'),
      sizer = f.line.querySelector('.cd-sizer');
    assert(gap);
    assert.equal(sizer.textContent, c.target);
    assert.equal(sizer.getAttribute('aria-hidden'), 'true');
    assert.equal(ctx.onQuestion(f.line), true);
    for (const node of [f.wrap, f.line, gap, sizer, sizer.childNodes[0]]) {
      assert.equal(selectionClosed(selected(node), ctx), true);
    }
    assert.equal(
      selectionClosed(
        {
          commonAncestorContainer: f.root,
          startContainer: f.root,
          endContainer: f.root,
          intersectsNode: () => true,
        },
        ctx,
      ),
      true,
    );
    assert.equal(f.session.reads.length, 0);
  }
});
test('all 323 front and back presses carry the visible paragraph only, with one stable opaque key', async () => {
  const show = await mounted(),
    keys = new Set();
  for (const c of deck.cards) {
    const expected = expectedKey(c),
      text = paragraphOf(c);
    assert(!keys.has(expected));
    keys.add(expected);
    const f = show(c, false);
    assert.equal(f.marks().length, 1, 'no reading on the question');
    assert.equal(play(f, 'context-passage', text.replace(c.target, '')), expected);
    const b = show(c, true);
    assert.equal(play(b, 'context-passage', text), expected);
    assert.equal(selectionClosed(selected(b.line), b.session.selection.context()), false);
    const readings = readingsOf(c);
    assert.equal(b.marks().length, readings.length === 1 ? 2 : 1);
    if (readings.length === 1) assert.equal(play(b, 'context-word', readings[0]), expected);
  }
  assert.equal(keys.size, 323);
});
test('a different hidden target, reading and hint cannot become spoken or selected', async () => {
  const show = await mounted();
  const c = {
    id: 'fixture-only',
    target: '熱帯雨林',
    reading: 'ねったいうりん',
    readings: ['ねったいうりん'],
    sentences: ['北へ。', '熱帯雨林の中です。', '終わりです。'],
  };
  const f = show(c, false),
    gap = f.line.querySelector('.cd-gap');
  gap.append(
    h('span', 'cd-footnote', '読みの秘密です。'),
    h('span', 'cd-hidden', 'ねったいうりん'),
  );
  assert.equal(play(f, 'context-passage', '北へ。の中です。終わりです。'), expectedKey(c));
  assert.equal(selectionClosed(selected(gap), f.session.selection.context()), true);
});
// Changed 2026-12-22 for the owner's musts M2 ("every card side") and M3 ("front included, and the button is always
// there"): this used to assert that the app itself shows no Context control. Now it asserts exactly one on each face, and
// that the question's never says the hidden word.
test('in the app each face of every Context card has one control, and the question never says the hidden word', async () => {
  const off = await mounted(false);
  // a mark of punctuation left alone beside the gap is no sentence, so the words are compared
  const bare = (line) => line.replace(/[\p{P}\s]/gu, '');
  for (const card of deck.cards) {
    const text = card.sentences.join('');
    const at = text.indexOf(card.target);
    const said = (f, id) => {
      const marks = f.marks();
      assert.deepEqual(
        marks.map((m) => m.dataset.voiceSay),
        [id],
      );
      assert.equal(marks[0].getAttribute('aria-label'), 'Listen to the whole passage');
      marks[0].click();
      return Array.from(f.session.reads.at(-1).sentences, (one) => one.text).join('');
    };
    assert.equal(
      bare(said(off(card, false), 'context-front')),
      bare(text.slice(0, at) + text.slice(at + card.target.length)),
    );
    assert.equal(bare(said(off(card, true), 'context-back')), bare(text));
  }
});
test('a plain unmarked paragraph never gains a Context control', async () => {
  const s = rehearse();
  await s.flush();
  const plain = h('p', 'cd-front', '別の文です。');
  s.doc.querySelectorAll = (q) => (q.includes('.cd-front') && plain.matches(q) ? [plain] : []);
  s.api.mount(s.doc);
  assert.equal(plain.childNodes.length, 1);
  assert.equal(s.reads.length, 0);
});
