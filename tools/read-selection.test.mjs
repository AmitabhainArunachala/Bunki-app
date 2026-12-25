/** Selected Japanese is read when its button is pressed (modules/read-selection.mjs), and at no other time.
 *
 * What stays of the ear (modules/ear.mjs, taken out on 2026-12-22 by the owner's word): which words a selection holds, where
 * no button is offered, what a press asks the voice for, and that nothing else on the page speaks or is held back.
 * Nothing here makes a sound or reaches a server: `speak` is a recording fake. */
import { describe, expect, it } from 'vitest';

import {
  READ_SELECTION_CSS,
  VOICE_SLOW,
  installReadSelection,
  noVoiceLine,
  rangeText,
  selectionClosed,
  speakable,
} from '../prototypes/corridor/modules/read-selection.mjs';
import { VOICE_LINE_STANDS_MS, voiceLineOf } from '../prototypes/corridor/modules/voice-lines.mjs';

/* ------------------------------------------------------------------ small DOM fixtures */
const text = (value) => ({ nodeType: 3, nodeValue: value, parentNode: null });
function h(tag, attrs = {}, ...kids) {
  const classes = String(attrs.class || '')
    .split(/\s+/)
    .filter(Boolean);
  const node = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    className: classes.join(' '),
    hidden: !!attrs.hidden,
    style: { display: attrs.display || '' },
    classList: { contains: (name) => classes.includes(name) },
    getAttribute: (name) =>
      name in attrs && name !== 'class' && name !== 'display' ? String(attrs[name]) : null,
    childNodes: [],
    parentNode: null,
  };
  for (const kid of kids) {
    const child = typeof kid === 'string' ? text(kid) : kid;
    child.parentNode = node;
    node.childNodes.push(child);
  }
  return node;
}
const page = (...kids) => h('body', {}, h('main', {}, ...kids));
const textIn = (element, value) => {
  const stack = [element];
  while (stack.length) {
    const node = stack.shift();
    if (node.nodeType === 3 && node.nodeValue.includes(value)) return node;
    if (node.childNodes) stack.unshift(...node.childNodes);
  }
  throw new Error(`no text ${value}`);
};
const ja = (j) => j;
const en = (_j, e) => e;

describe('the words a selection holds', () => {
  it('a selection read by the 読む chip leaves out a field it runs across', () => {
    const p = h(
      'p',
      {},
      '前の文。',
      h('span', { contenteditable: 'true' }, '下書き。'),
      '後の文。',
    );
    page(p);
    const range = {
      commonAncestorContainer: p,
      startContainer: textIn(p, '前の文'),
      startOffset: 0,
      endContainer: textIn(p, '後の文'),
      endOffset: 4,
      intersectsNode: () => true,
    };
    expect(rangeText(range)).toBe('前の文。後の文。');
  });

  it('leaves out the readings above words, the notes and the app’s own controls', () => {
    const p = h(
      'p',
      {},
      h('ruby', {}, '雨', h('rt', {}, 'あめ')),
      'が降る。',
      h('button', { class: 'play-mark' }, '音'),
      h('span', { class: 'voice-note' }, '音声なし'),
    );
    page(p);
    const range = {
      commonAncestorContainer: p,
      startContainer: textIn(p, '雨'),
      startOffset: 0,
      endContainer: textIn(p, 'が降る'),
      endOffset: 4,
    };
    expect(rangeText(range)).toBe('雨が降る。');
  });

  it('spaces the page puts between Japanese words are not read, and nor is English', () => {
    const said = (value) => speakable(value).map((one) => one.text);
    expect(said('自動車 、 産業 機械 と AI のデータセンター。')).toEqual([
      '自動車、産業機械とAIのデータセンター。',
    ]);
    expect(said('産 Products サン · うむ')).toEqual(['産サン·うむ']);
    expect(said('Begin 15 new N2 cards.')).toEqual([]);
  });
});

describe('on a card’s question face the only voice is the card’s own control', () => {
  const within = (outer, node) => {
    for (let at = node; at; at = at.parentNode) if (at === outer) return true;
    return false;
  };
  const deckFace = () => {
    const target = h('span', { class: 'kp-target' }, '高学歴');
    const sentence = h('p', { class: 'kp-sentence' }, '彼は', target, 'の人だ。');
    const control = h('button', { id: 'kp-listen-front', class: 'card-voice' });
    const card = h(
      'article',
      { class: 'kp-card' },
      h('div', { class: 'kp-eyebrow' }, '意味は？', control),
      sentence,
    );
    const above = h('p', {}, '前の段落です。');
    const below = h('p', {}, '後の段落です。');
    page(above, card, below);
    return { target, sentence, control, card, above, below };
  };

  it('a selection that lies in, starts in, ends in or spans a question face is closed; one beside it is not', () => {
    const { target, sentence, card, above, below } = deckFace();
    // the control stands: even its asked word is never offered
    const ctx = { onQuestion: (node) => within(card, node) };
    const main = card.parentNode;
    const all = (...roots) => {
      const out = new Set();
      const walk = (node) => {
        out.add(node);
        for (const kid of node.childNodes || []) walk(kid);
      };
      roots.forEach(walk);
      return out;
    };
    const range = (start, end, common, inRange) => ({
      startContainer: start,
      startOffset: 0,
      endContainer: end,
      endOffset: 1,
      commonAncestorContainer: common,
      intersectsNode: (node) => inRange.has(node),
    });
    const word = textIn(target, '高学歴');
    expect(selectionClosed(range(word, word, word, all(word)), ctx)).toBe(true);
    expect(selectionClosed(range(textIn(above, '前'), word, main, all(above, card)), ctx)).toBe(
      true,
    );
    expect(
      selectionClosed(
        range(textIn(sentence, 'の人だ'), textIn(below, '後'), main, all(card, below)),
        ctx,
      ),
    ).toBe(true);
    expect(
      selectionClosed(
        range(textIn(above, '前'), textIn(below, '後'), main, all(above, card, below)),
        ctx,
      ),
    ).toBe(true);
    expect(
      selectionClosed(range(textIn(above, '前'), textIn(above, '前'), above, all(above)), ctx),
    ).toBe(false);
    expect(
      selectionClosed(range(textIn(below, '後'), textIn(below, '後'), below, all(below)), ctx),
    ).toBe(false);
  });

  it('an app that cannot tell leaves the selection closed', () => {
    const { above } = deckFace();
    const word = textIn(above, '前');
    const ctx = {
      onQuestion: () => {
        throw new Error('gone');
      },
    };
    const range = { startContainer: word, endContainer: word, commonAncestorContainer: word };
    expect(selectionClosed(range, ctx)).toBe(true);
  });
});

describe('the line that says why there is no voice', () => {
  it('the no-voice line is the cause’s own line, in both languages', () => {
    for (const reason of [
      'not-paired',
      'offline',
      'network-failed',
      'day-budget',
      'budget-exhausted',
    ]) {
      expect(noVoiceLine(reason, en)).toBe(voiceLineOf(reason)[1]);
      expect(noVoiceLine(reason, ja)).toBe(voiceLineOf(reason)[0]);
    }
    expect(noVoiceLine('offline', en)).not.toBe(noVoiceLine('network-failed', en));
  });
  it('the voice layer’s own line stands for every reason (it knows when today’s limit resets)', () => {
    const plain = { line: (r) => `seam line for ${r}` };
    expect(noVoiceLine('day-budget', en, plain)).toBe('seam line for day-budget');
    expect(noVoiceLine('request-rate-limit', en)).toBe(voiceLineOf('request-rate-limit')[1]);
  });
  it('its own time limit says the voice took too long, not that the server is busy (K3)', () => {
    expect(noVoiceLine(VOICE_SLOW, en)).toBe(voiceLineOf('voice-timeout')[1]);
    expect(noVoiceLine(VOICE_SLOW, ja)).toBe(voiceLineOf('voice-timeout')[0]);
    expect(noVoiceLine(VOICE_SLOW, en)).not.toMatch(/busy/i);
    expect(noVoiceLine('voice-unavailable', en)).toMatch(/busy/i);
  });
  it('its colours come from the look, and the line is wrapped 16 px inside the screen', () => {
    expect(READ_SELECTION_CSS).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(READ_SELECTION_CSS).not.toMatch(/rgba?\(/i);
    expect(READ_SELECTION_CSS).toMatch(/max-width: calc\(100vw - 32px\)/);
  });
});

/* ------------------------------------------------------------------ the button itself */
/** A page with one paragraph, a selection of it, a clock of its own and a voice that only records. */
function rig({ tx = en, cannot = () => null, onQuestion = () => false } = {}) {
  let clock = 0;
  const timers = [];
  const made = [];
  const heard = { doc: {}, view: {} };
  const listen = (where) => (type, run) => (heard[where][type] ||= []).push(run);
  const paragraph = h('p', {}, '雨が降る。');
  paragraph.isConnected = true;
  paragraph.closest = () => null;
  page(paragraph);
  const words = paragraph.childNodes[0];
  words.isConnected = true;
  const element = (tag) => {
    const own = {};
    const node = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      hidden: false,
      isConnected: false,
      style: { setProperty() {} },
      setAttribute() {},
      addEventListener: (type, run) => (own[type] = run),
      getBoundingClientRect: () => ({ left: 100, bottom: 100, top: 68, width: 60 }),
      press: () => own.click({ preventDefault() {}, stopPropagation() {} }),
    };
    made.push(node);
    return node;
  };
  const view = {
    innerWidth: 390,
    innerHeight: 844,
    addEventListener: listen('view'),
    setTimeout: (run, ms) => timers.push({ run, at: clock + ms }),
    clearTimeout: (id) => {
      if (timers[id - 1]) timers[id - 1].run = null;
    },
    getSelection: () => selection,
  };
  const joined = (node) => (node.isConnected = true);
  const doc = {
    defaultView: view,
    head: { append() {} },
    body: { append: joined },
    getElementById: () => null,
    createElement: element,
    addEventListener: listen('doc'),
  };
  let selection = null;
  const reads = [];
  const api = installReadSelection({
    doc,
    tx,
    cannot,
    context: () => ({ view: 'today', onQuestion }),
    speak: (passage, done) => {
      const one = { ...passage, done, stopped: false };
      reads.push(one);
      return {
        stop() {
          one.stopped = true;
          done('stopped');
        },
      };
    },
  });
  const wait = (ms) => {
    clock += ms;
    for (const timer of timers) {
      if (!timer.run || timer.at > clock) continue;
      const { run } = timer;
      timer.run = null;
      run();
    }
  };
  const [chip, why] = [
    made.find((one) => one.className === 'read-selection'),
    made.find((one) => one.className === 'read-selection-why'),
  ];
  return {
    api,
    chip,
    why,
    reads,
    heard,
    words,
    wait,
    select(on = true) {
      const range = {
        startContainer: words,
        startOffset: 0,
        endContainer: words,
        endOffset: 5,
        commonAncestorContainer: words,
        collapsed: false,
        getClientRects: () => [{ right: 70, bottom: 60, top: 36, width: 65, height: 24 }],
      };
      selection = on ? { rangeCount: 1, isCollapsed: false, getRangeAt: () => range } : null;
      for (const run of heard.doc.selectionchange) run();
      wait(125);
    },
  };
}

describe('the button beside a selection', () => {
  it('nothing speaks until it is pressed; then the selection is asked for once', () => {
    const page = rig();
    page.select();
    page.wait(60000);
    expect(page.chip.hidden).toBe(false);
    expect(page.chip.textContent).toBe('Listen');
    expect(page.reads).toEqual([]);
    page.chip.press();
    expect(page.reads.map((one) => one.sentences.map((s) => s.text))).toEqual([['雨が降る。']]);
    // the key the clips on his devices already have, so what he has heard stays free and works offline
    expect(page.reads[0].voiceKey).toMatch(/^word:ear\.today\.[0-9a-z]+$/u);
  });
  it('takes no tap, key or resting pointer of the page: only a changed selection and a scroll are heard', () => {
    const page = rig();
    expect(Object.keys(page.heard.doc)).toEqual(['selectionchange']);
    expect(Object.keys(page.heard.view)).toEqual(['scroll']);
  });
  it('is named in the interface’s language', () => {
    const page = rig({ tx: ja });
    page.select();
    expect(page.chip.textContent).toBe('読む');
  });
  it('a second press while it speaks stops it; a press after it ended says it again', () => {
    const page = rig();
    page.select();
    page.chip.press();
    page.chip.press();
    expect(page.reads).toHaveLength(1);
    expect(page.reads[0].stopped).toBe(true);
    page.chip.press();
    page.reads[1].done('done');
    page.chip.press();
    expect(page.reads).toHaveLength(3);
  });
  it('with no voice it asks for nothing and says why for as long as any control’s line stands', () => {
    const page = rig({ cannot: () => 'offline' });
    page.select();
    page.chip.press();
    expect(page.reads).toEqual([]);
    expect(page.why.hidden).toBe(false);
    expect(page.why.textContent).toBe(voiceLineOf('offline')[1]);
    page.wait(VOICE_LINE_STANDS_MS);
    expect(page.why.hidden).toBe(true);
  });
  it('goes when the selection goes, when the screen changes, and is never offered on a question face', () => {
    const page = rig();
    page.select();
    page.chip.press();
    page.select(false);
    expect(page.chip.hidden).toBe(true);
    page.select();
    page.api.stop();
    expect(page.chip.hidden).toBe(true);
    expect(page.reads[0].stopped).toBe(true);
    page.chip.press();
    expect(page.reads).toHaveLength(1);
    const question = rig({ onQuestion: () => true });
    question.select();
    expect(question.chip.hidden).toBe(true);
  });
});
