/**
 * The ear (B2, 2026-11-11): one gesture that speaks any Japanese on any screen of Bunki.
 *
 *  a. its state machine, transition by transition, as the behaviour table names them (off, armed, held on, speaking,
 *     no voice), with a second tap stopping the voice, arming while a voice speaks, and one request per rest;
 *  b. how it finds the unit that speaks, on small hand-built DOM fixtures: a sentence in running text, a button row, a
 *     web node, a galaxy word, a kana reading the element carries, and text with no Japanese ignored;
 *  c. with the ear off and no Option key, its click handler touches nothing.
 *
 * Nothing here makes a sound or reaches a server: `speak` is a recording fake.
 */
import vm from 'node:vm';

import { describe, expect, it } from 'vitest';

// one namespace, so that a name a base lacks fails its own tests and not the whole file
import * as ear from '../prototypes/corridor/modules/ear.mjs';
import { voiceEarLabel, voiceLineOf } from '../prototypes/corridor/modules/voice-lines.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';

const {
  EAR_CSS,
  FLOOR,
  appControlAt,
  chooseTone,
  contrast,
  luminance,
  rgbaOf,
  createEarMachine,
  earClick,
  earKey,
  earLabel,
  findUnit,
  noVoiceLine,
  rangeText,
} = ear;

/* ------------------------------------------------------------------ a fake clock and a fake voice */
function rig({ cannot = () => null } = {}) {
  let clock = 0;
  const timers = [];
  const calls = { speak: [], stops: [] };
  const handles = [];
  const machine = createEarMachine({
    speak: (unit, done) => {
      const handle = {
        unit,
        done,
        stopped: false,
        stop() {
          this.stopped = true;
          calls.stops.push(unit.key);
          done('stopped', null);
        },
      };
      calls.speak.push(unit);
      handles.push(handle);
      return handle;
    },
    cannot,
    schedule: (fn, ms) => {
      const timer = { at: clock + ms, fn, live: true };
      timers.push(timer);
      return timer;
    },
    cancel: (timer) => {
      if (timer) timer.live = false;
    },
  });
  const advance = (ms) => {
    clock += ms;
    for (const timer of timers.filter((t) => t.live && t.at <= clock)) {
      timer.live = false;
      timer.fn();
    }
  };
  return { machine, calls, handles, advance };
}
const unit = (key, text = key) => ({
  key,
  kind: 'element',
  sentences: [{ text }],
  voiceKey: `word:${key}`,
});
const A = unit('雨');
const B = unit('晴れ');

describe('a. the ear’s state machine', () => {
  it('a tap the ear reads is his press; a resting pointer is not (rule 8: his press asks even inside the short wait)', () => {
    const asked = [];
    const spoken = [];
    const machine = createEarMachine({
      speak: (u, done, press) => {
        spoken.push([u.key, press]);
        return { stop() {} };
      },
      // inside the wait after a lost connection: no voice for a read by itself, his press asks
      cannot: (u, press) => {
        asked.push([u.key, press]);
        return press ? null : 'network-failed';
      },
      schedule: (fn, ms) => {
        const timer = { fn, ms, live: true };
        timers.push(timer);
        return timer;
      },
      cancel: (timer) => {
        if (timer) timer.live = false;
      },
    });
    const timers = [];
    machine.tapEar();
    machine.click({ unit: A, pointer: 'mouse' });
    machine.click({ unit: B, pointer: 'mouse', alt: true });
    machine.speakNow(unit('読む'));
    machine.holdEar();
    machine.click({ unit: unit('指'), pointer: 'touch' });
    machine.hover({ unit: unit('休'), pointer: 'mouse' });
    // the pointer rests there for its 0.4 s
    for (const timer of timers.filter((t) => t.live && t.ms === ear.REST_MS)) timer.fn();
    expect(asked).toEqual([
      ['雨', true],
      ['晴れ', true],
      ['読む', true],
      ['指', true],
      ['休', false],
    ]);
    expect(spoken).toEqual([
      ['雨', true],
      ['晴れ', true],
      ['読む', true],
      ['指', true],
    ]);
    expect(machine.display()).toBe('novoice');
    expect(machine.reason()).toBe('network-failed');
  });

  it('rests off; one tap arms it, another tap rests it', () => {
    const { machine } = rig();
    expect(machine.display()).toBe('off');
    machine.tapEar();
    expect(machine.display()).toBe('armed');
    machine.tapEar();
    expect(machine.display()).toBe('off');
  });

  it('armed: the next tap on Japanese speaks it, does nothing else, and the ear goes off', () => {
    const { machine, calls, handles } = rig();
    machine.tapEar();
    expect(machine.click({ unit: A, pointer: 'mouse' })).toBe('consume');
    expect(calls.speak.map((u) => u.key)).toEqual(['雨']);
    expect(machine.mode()).toBe('off');
    expect(machine.display()).toBe('speaking');
    handles[0].done('done', null);
    expect(machine.display()).toBe('off');
    // the ear went off: the tap after that is the app's own
    expect(machine.click({ unit: B, pointer: 'mouse' })).toBe('pass');
    expect(calls.speak).toHaveLength(1);
  });

  it('armed: a tap on something with no Japanese is the app’s, and the ear stays armed', () => {
    const { machine, calls } = rig();
    machine.tapEar();
    expect(machine.click({ unit: null, pointer: 'touch' })).toBe('pass');
    expect(machine.display()).toBe('armed');
    expect(calls.speak).toHaveLength(0);
  });

  it('held on (a long press): on a phone a tap on running text speaks it, until the ear is tapped off (controls: R-a, below)', () => {
    const { machine, calls, handles } = rig();
    machine.holdEar();
    expect(machine.display()).toBe('held');
    expect(machine.click({ unit: A, pointer: 'touch' })).toBe('consume');
    handles[0].done('done', null);
    expect(machine.display()).toBe('held');
    expect(machine.click({ unit: B, pointer: 'touch' })).toBe('consume');
    expect(calls.speak.map((u) => u.key)).toEqual(['雨', '晴れ']);
    handles[1].done('done', null);
    machine.tapEar();
    expect(machine.display()).toBe('off');
    expect(machine.click({ unit: A, pointer: 'touch' })).toBe('pass');
    expect(calls.speak).toHaveLength(2);
  });

  it('a long press holds it on from armed too', () => {
    const { machine } = rig();
    machine.tapEar();
    machine.holdEar();
    expect(machine.display()).toBe('held');
  });

  it('held on, on the Mac: clicks behave as usual; resting the pointer 0.4 s on Japanese speaks it', () => {
    const { machine, calls, advance } = rig();
    machine.holdEar();
    expect(machine.click({ unit: A, pointer: 'mouse' })).toBe('pass');
    expect(calls.speak).toHaveLength(0);
    machine.hover({ unit: A, pointer: 'mouse' });
    advance(399);
    expect(calls.speak).toHaveLength(0);
    advance(1);
    expect(calls.speak.map((u) => u.key)).toEqual(['雨']);
  });

  it('one request per rest: moving within the same unit does not ask again', () => {
    const { machine, calls, handles, advance } = rig();
    machine.holdEar();
    machine.hover({ unit: A, pointer: 'mouse' });
    advance(400);
    for (let i = 0; i < 10; i += 1) {
      machine.hover({ unit: unit('雨'), pointer: 'mouse' });
      advance(500);
    }
    expect(calls.speak).toHaveLength(1);
    handles[0].done('done', null);
    for (let i = 0; i < 5; i += 1) {
      machine.hover({ unit: A, pointer: 'mouse' });
      advance(500);
    }
    expect(calls.speak).toHaveLength(1);
    // leaving the unit and resting on it again is a new rest
    machine.hover({ unit: null, pointer: 'mouse' });
    machine.hover({ unit: A, pointer: 'mouse' });
    advance(400);
    expect(calls.speak).toHaveLength(2);
  });

  it('a pass across a unit shorter than the rest asks nothing', () => {
    const { machine, calls, advance } = rig();
    machine.holdEar();
    machine.hover({ unit: A, pointer: 'mouse' });
    advance(300);
    machine.hover({ unit: B, pointer: 'mouse' });
    advance(300);
    machine.hover({ unit: null, pointer: 'mouse' });
    advance(2000);
    expect(calls.speak).toHaveLength(0);
  });

  it('held on, on the Mac: a click during a rest is the app’s, and that rest then asks nothing', () => {
    const { machine, calls, advance } = rig();
    machine.holdEar();
    machine.hover({ unit: A, pointer: 'mouse' });
    advance(200);
    expect(machine.click({ unit: A, pointer: 'mouse' })).toBe('pass');
    advance(2000);
    machine.hover({ unit: A, pointer: 'mouse' });
    advance(2000);
    expect(calls.speak).toHaveLength(0);
  });

  it('a new rest cancels a request still in flight', () => {
    const { machine, calls, handles, advance } = rig();
    machine.holdEar();
    machine.hover({ unit: A, pointer: 'mouse' });
    advance(400);
    machine.hover({ unit: B, pointer: 'mouse' });
    advance(400);
    expect(handles[0].stopped).toBe(true);
    expect(calls.speak.map((u) => u.key)).toEqual(['雨', '晴れ']);
    expect(machine.speaking()).toBe('晴れ');
  });

  it('the rest is the Mac’s: a finger never rests, and a rest asks nothing unless the ear is held on', () => {
    const { machine, calls, advance } = rig();
    machine.holdEar();
    machine.hover({ unit: A, pointer: 'touch' });
    advance(1000);
    machine.tapEar();
    machine.hover({ unit: A, pointer: 'mouse' });
    advance(1000);
    machine.tapEar();
    machine.tapEar();
    machine.hover({ unit: A, pointer: 'mouse' });
    advance(1000);
    expect(calls.speak).toHaveLength(0);
  });

  it('speaking: a second tap on the same unit stops it, and does nothing else', () => {
    const { machine, calls, handles } = rig();
    machine.tapEar();
    machine.click({ unit: A, pointer: 'touch' });
    expect(machine.click({ unit: unit('雨'), pointer: 'touch' })).toBe('consume');
    expect(handles[0].stopped).toBe(true);
    expect(calls.speak).toHaveLength(1);
    expect(machine.display()).toBe('off');
  });

  it('held on: a second tap on the unit being read stops it; the ear stays held on', () => {
    const { machine, handles } = rig();
    machine.holdEar();
    machine.click({ unit: A, pointer: 'touch' });
    expect(machine.click({ unit: A, pointer: 'touch' })).toBe('consume');
    expect(handles[0].stopped).toBe(true);
    expect(machine.display()).toBe('held');
  });

  it('arming while a voice speaks: the mark shows armed, and the next tap stops that voice and speaks the new unit', () => {
    const { machine, calls, handles } = rig();
    machine.tapEar();
    machine.click({ unit: A, pointer: 'mouse' });
    expect(machine.display()).toBe('speaking');
    machine.tapEar();
    expect(machine.display()).toBe('armed');
    expect(machine.voice()).toBe(true);
    expect(machine.click({ unit: B, pointer: 'mouse' })).toBe('consume');
    expect(handles[0].stopped).toBe(true);
    expect(calls.speak.map((u) => u.key)).toEqual(['雨', '晴れ']);
    expect(machine.display()).toBe('speaking');
  });

  it('held on while a voice speaks: the next tap stops it and speaks the new unit (one sound at a time)', () => {
    const { machine, calls, handles } = rig();
    machine.holdEar();
    machine.click({ unit: A, pointer: 'touch' });
    machine.click({ unit: B, pointer: 'touch' });
    expect(handles[0].stopped).toBe(true);
    expect(handles[1].stopped).toBe(false);
    expect(calls.speak.map((u) => u.key)).toEqual(['雨', '晴れ']);
  });

  it('an end that belongs to an earlier read does not end the one speaking now', () => {
    const { machine, handles } = rig();
    machine.holdEar();
    machine.click({ unit: A, pointer: 'touch' });
    machine.click({ unit: B, pointer: 'touch' });
    handles[0].done('done', null);
    expect(machine.speaking()).toBe('晴れ');
    expect(machine.display()).toBe('speaking');
  });

  it('no voice: nothing is requested, the mark is struck with the reason for about four seconds, then rests off', () => {
    const { machine, calls, advance } = rig({ cannot: () => 'not-paired' });
    machine.tapEar();
    expect(machine.click({ unit: A, pointer: 'touch' })).toBe('consume');
    expect(calls.speak).toHaveLength(0);
    expect(machine.display()).toBe('novoice');
    expect(machine.reason()).toBe('not-paired');
    advance(3999);
    expect(machine.display()).toBe('novoice');
    advance(1);
    expect(machine.display()).toBe('off');
  });

  it('no voice while held on: struck, then off', () => {
    const { machine, advance } = rig({ cannot: () => 'offline' });
    machine.holdEar();
    machine.click({ unit: A, pointer: 'touch' });
    expect(machine.display()).toBe('novoice');
    advance(4000);
    expect(machine.display()).toBe('off');
  });

  it('a read the server refuses (today’s budget used) ends struck, with its reason', () => {
    const { machine, handles } = rig();
    machine.tapEar();
    machine.click({ unit: A, pointer: 'touch' });
    handles[0].done('error', 'day-budget');
    expect(machine.display()).toBe('novoice');
    expect(machine.reason()).toBe('day-budget');
  });

  it('a read with nothing Japanese to say ends quietly, not struck', () => {
    const { machine, handles } = rig();
    machine.tapEar();
    machine.click({ unit: A, pointer: 'touch' });
    handles[0].done('error', 'nothing-to-say');
    expect(machine.display()).toBe('off');
  });

  it('a tap on the struck ear arms it again', () => {
    const { machine } = rig({ cannot: () => 'offline' });
    machine.tapEar();
    machine.click({ unit: A, pointer: 'touch' });
    machine.tapEar();
    expect(machine.display()).toBe('armed');
  });

  it('off: Option-click on Japanese speaks it (the Mac), and a plain click is the app’s own', () => {
    const { machine, calls } = rig();
    expect(machine.click({ unit: A, pointer: 'mouse', alt: false })).toBe('pass');
    expect(calls.speak).toHaveLength(0);
    expect(machine.click({ unit: A, pointer: 'mouse', alt: true })).toBe('consume');
    expect(calls.speak.map((u) => u.key)).toEqual(['雨']);
    expect(machine.mode()).toBe('off');
  });

  it('the 読む chip speaks a selection whatever the ear’s state', () => {
    const { machine, calls } = rig();
    machine.speakNow(unit('雨が降る。風が吹く。'));
    expect(calls.speak).toHaveLength(1);
    expect(machine.display()).toBe('speaking');
  });

  it('stop ends the read the ear started (the screen changed)', () => {
    const { machine, handles } = rig();
    machine.holdEar();
    machine.click({ unit: A, pointer: 'touch' });
    machine.stop();
    expect(handles[0].stopped).toBe(true);
    expect(machine.display()).toBe('held');
  });
});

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
const said = (u) => u.sentences.map((s) => s.text);
const context = { view: 'words' };

describe('b. the unit that speaks', () => {
  it('in running text, the sentence under the pointer', () => {
    const p = h('p', {}, '今日は雨が降っている。明日は晴れるでしょう。');
    page(p);
    const node = p.childNodes[0];
    const second = findUnit(node, { offset: 14, context });
    expect(second.kind).toBe('sentence');
    expect(said(second)).toEqual(['明日は晴れるでしょう。']);
    expect(second.range).toMatchObject({
      startNode: node,
      startOffset: 11,
      endNode: node,
      endOffset: 22,
    });
    const first = findUnit(node, { offset: 2, context });
    expect(said(first)).toEqual(['今日は雨が降っている。']);
    expect(first.key).not.toBe(second.key);
    expect(findUnit(node, { offset: 4, context }).key).toBe(first.key);
  });

  it('a sentence that runs across the reader’s word spans is one unit, its readings above the words left out', () => {
    const p = h(
      'p',
      { class: 'reader-prose' },
      h('span', { class: 'tok content' }, '自動車'),
      h('span', { class: 'tok plain' }, '、'),
      h('span', { class: 'tok content' }, h('ruby', {}, '産業', h('rt', {}, 'さんぎょう'))),
      h('span', { class: 'tok plain' }, 'が'),
      // the reader's word spans are inline-flex boxes (seen in the built app): still words of one sentence
      h(
        'span',
        { class: 'token-door' },
        h(
          'span',
          { class: 'tok content', role: 'presentation', display: 'inline-flex' },
          // a flex item is blockified: the word's own span computes as display: block
          h('span', { class: 'tok-word', display: 'block' }, '伸びる'),
        ),
      ),
      h('span', { class: 'tok plain' }, '。'),
      h('span', { class: 'tok annotation', 'data-reader-annotation': 'true' }, '（のびる）'),
      h('span', { class: 'tok content' }, '次'),
      h('span', { class: 'tok plain' }, 'の文。'),
    );
    page(h('div', { id: 'reader' }, p));
    const target = textIn(p, '伸びる');
    const u = findUnit(target, {
      offset: 1,
      context: { ...context, articleOf: () => 'wikinews:1403' },
    });
    expect(u.kind).toBe('sentence');
    expect(said(u)).toEqual(['自動車、産業が伸びる。']);
    expect(u.voiceKey).toBe('article:wikinews:1403');
    expect(u.range.startNode).toBe(textIn(p, '自動車'));
    expect(u.range.endNode).toBe(textIn(p, '。'));
    // a tap on a reading above a word is the sentence that word stands in
    expect(said(findUnit(textIn(p, 'さんぎょう'), { offset: 0, context }))).toEqual([
      '自動車、産業が伸びる。',
    ]);
  });

  it('a link inside running text is part of its sentence', () => {
    const p = h('p', {}, '詳しくは', h('a', { href: '#x' }, '辞書'), 'を見てください。');
    page(p);
    const u = findUnit(textIn(p, '辞書'), { offset: 0, context });
    expect(u.kind).toBe('sentence');
    expect(said(u)).toEqual(['詳しくは辞書を見てください。']);
  });

  it('on a search row, the row: its word as the key, its kana reading as the text', () => {
    const row = h(
      'button',
      { class: 'nav-search-row', type: 'button' },
      h('span', { class: 'nsr-glyph' }, '門戸'),
      h(
        'span',
        { class: 'nsr-stack' },
        h('span', { class: 'nsr-read' }, 'もんこ'),
        h('span', { class: 'nsr-gloss' }, 'door'),
      ),
    );
    page(h('div', { class: 'search-page-results' }, row));
    for (const where of ['門戸', 'もんこ', 'door']) {
      const u = findUnit(textIn(row, where), { offset: 0, context });
      expect(u.kind).toBe('element');
      expect(u.element).toBe(row);
      expect(said(u)).toEqual(['もんこ']);
      expect(u.voiceKey).toBe('word:門戸');
    }
  });

  it('a kanji row’s several readings are read one after another', () => {
    const row = h(
      'button',
      { class: 'nav-search-row' },
      h('span', { class: 'nsr-glyph' }, '門'),
      h(
        'span',
        { class: 'nsr-stack' },
        h(
          'span',
          { class: 'nsr-read ja-flow' },
          h('span', { class: 'ja-unit' }, 'モン・'),
          h('span', { class: 'ja-unit' }, 'かど・'),
          'と',
        ),
        h('span', { class: 'nsr-gloss' }, 'Gate'),
      ),
    );
    page(row);
    const u = findUnit(textIn(row, '門'), { context });
    expect(said(u)).toEqual(['モン、かど、と']);
    expect(u.voiceKey).toBe('word:門');
  });

  it('on a compound row, the word without its gloss, sent as its reading', () => {
    const row = h(
      'button',
      { class: 'entry-row compound' },
      h(
        'span',
        { class: 'row-stack' },
        h(
          'span',
          { class: 'row-word' },
          '専',
          h('span', { class: 'row-self' }, '門'),
          h('span', { class: 'row-reading' }, 'せんもん'),
        ),
        h('span', { class: 'row-gloss' }, 'speciality'),
      ),
      h('span', { class: 'row-go' }, '›'),
    );
    page(h('div', { class: 'entry-rows' }, row));
    const u = findUnit(textIn(row, '専'), { context });
    expect(u.element).toBe(row);
    expect(said(u)).toEqual(['せんもん']);
    expect(u.voiceKey).toBe('word:専門');
  });

  it('a web node: its Japanese, with no reading to send', () => {
    const node = h(
      'button',
      { class: 'ww-node ww-n-word', 'data-ww-key': '専門' },
      h(
        'span',
        { class: 'ww-nb' },
        h('span', { class: 'ww-g', lang: 'ja' }, '専', h('b', {}, '門')),
        h('span', { class: 'ww-st', 'aria-hidden': 'true' }, '8'),
      ),
      h('span', { class: 'ww-cap' }, 'speciality'),
    );
    page(h('div', { class: 'ww-nodes' }, node));
    const u = findUnit(textIn(node, '門'), { context });
    expect(u.kind).toBe('element');
    expect(u.element).toBe(node);
    expect(said(u)).toEqual(['専門']);
    expect(u.voiceKey).toBe('word:専門');
  });

  it('a galaxy word (a div that is a button): its reading', () => {
    const word = h(
      'div',
      { class: 'word', role: 'button' },
      h('span', { class: 'yomi', lang: 'ja' }, 'たんなる'),
      h('span', { class: 'base', lang: 'ja' }, '単なる'),
      h('span', { class: 'gloss', lang: 'en' }, 'mere, simple'),
    );
    page(h('div', { id: 'sky' }, word));
    const u = findUnit(textIn(word, '単なる'), { context });
    expect(u.element).toBe(word);
    expect(said(u)).toEqual(['たんなる']);
    expect(u.voiceKey).toBe('word:単なる');
  });

  it('a kana reading the element carries as an attribute is the text sent', () => {
    const label = h('button', { 'data-reading': 'きかい' }, '機械');
    page(label);
    const u = findUnit(textIn(label, '機械'), { context });
    expect(said(u)).toEqual(['きかい']);
    expect(u.voiceKey).toBe('word:機械');
  });

  it('a “reading” that is not kana is not taken as the reading', () => {
    const row = h(
      'button',
      {},
      h('span', { class: 'row-word' }, '門'),
      h('span', { class: 'row-reading' }, '門 gate'),
    );
    page(row);
    expect(said(findUnit(textIn(row, '門'), { context }))).toEqual(['門門']);
  });

  it('a label or heading is its own unit, read as it stands', () => {
    const heading = h('h2', { class: 'headword' }, '方法');
    page(heading);
    const u = findUnit(textIn(heading, '方法'), { context });
    expect(said(u)).toEqual(['方法']);
  });

  it('a button that draws its Japanese as SVG text is that button; SVG text loose on the page is no unit', () => {
    const button = h(
      'button',
      { id: 'card-say' },
      h(
        'svg',
        { display: 'inline' },
        h('title', {}, 'speaker'),
        h('text', { display: 'inline' }, '音'),
      ),
    );
    const loose = h('svg', { display: 'inline' }, h('text', { display: 'inline' }, '絵の中の言葉'));
    const body = page(button);
    loose.parentNode = body;
    body.childNodes.push(loose);
    const u = findUnit(textIn(button, '音'), { context });
    expect(u.element).toBe(button);
    expect(said(u)).toEqual(['音']);
    expect(findUnit(textIn(loose, '絵'), { context })).toBe(null);
  });

  it('spaces the page puts between Japanese words are not read', () => {
    const p = h(
      'p',
      {},
      h('span', {}, '自動車 '),
      '、 ',
      h('span', {}, '産業 機械'),
      ' と AI のデータセンター。',
    );
    page(p);
    expect(said(findUnit(textIn(p, '産業'), { offset: 0, context }))).toEqual([
      '自動車、産業機械とAIのデータセンター。',
    ]);
  });

  // one rule for what is said (voice-seam.mjs, spokenText; M3, M14): the row's Japanese, its English word left out
  it('a row that mixes English and one kanji says the kanji and its readings, never the English', () => {
    const row = h(
      'button',
      { class: 'mini-kanji-row' },
      '産 Products ',
      h('span', {}, 'サン · うむ'),
    );
    page(row);
    expect(said(findUnit(textIn(row, '産'), { context }))).toEqual(['産サン·うむ']);
  });

  it('text with no Japanese is ignored', () => {
    const p = h('p', {}, 'Begin 15 new N2 cards.');
    const button = h('button', {}, 'Save');
    page(p, button);
    expect(findUnit(p.childNodes[0], { offset: 3, context })).toBe(null);
    expect(findUnit(button.childNodes[0], { context })).toBe(null);
    const mixed = h('p', {}, 'Good session. 「機械」は「きかい」と読みます。 Review it tomorrow.');
    page(mixed);
    expect(findUnit(mixed.childNodes[0], { offset: 2, context })).toBe(null);
    expect(said(findUnit(mixed.childNodes[0], { offset: 20, context }))).toEqual([
      '「機械」は「きかい」と読みます。',
    ]);
  });

  it('the ear’s own marks, a field being typed in and text outside any block are never units', () => {
    const own = h('button', { 'data-ear-own': '' }, '耳');
    const field = h('textarea', {}, '日本語の文。');
    const editable = h('div', { contenteditable: 'true' }, h('p', {}, '日本語の文。'));
    const body = page(own, field, editable);
    const loose = text('迷子の文。');
    loose.parentNode = body;
    body.childNodes.push(loose);
    expect(findUnit(own.childNodes[0], { context })).toBe(null);
    expect(findUnit(field.childNodes[0], { context })).toBe(null);
    expect(findUnit(textIn(editable, '日本語'), { offset: 0, context })).toBe(null);
    expect(findUnit(loose, { offset: 0, context })).toBe(null);
  });

  it('keys: a listen mark’s own key first, so a sentence its mark has spoken is a free replay', () => {
    const p = h('p', { class: 'example-ja', 'data-voice-host': 'example' }, '雨の日は本を読む。');
    page(p);
    const u = findUnit(p.childNodes[0], {
      offset: 1,
      context: { ...context, keyFor: () => 'word:雨' },
    });
    expect(u.voiceKey).toBe('word:雨');
  });

  it('keys: other text has one stable key per screen and text', () => {
    const p = h('p', {}, '一つ目の文。二つ目の文。');
    const q = h('p', {}, 'ほかの段落の文。');
    page(p, q);
    const one = findUnit(p.childNodes[0], { offset: 1, context: { view: 'today' } });
    const again = findUnit(p.childNodes[0], { offset: 1, context: { view: 'today' } });
    const two = findUnit(p.childNodes[0], { offset: 8, context: { view: 'today' } });
    const other = findUnit(q.childNodes[0], { offset: 1, context: { view: 'today' } });
    const elsewhere = findUnit(p.childNodes[0], { offset: 1, context: { view: 'learn' } });
    expect(one.voiceKey).toMatch(/^word:ear\.today\.[0-9a-z]+$/);
    expect(again.voiceKey).toBe(one.voiceKey);
    expect(two.voiceKey).toBe(one.voiceKey); // one paragraph keeps one narrator
    expect(other.voiceKey).not.toBe(one.voiceKey);
    expect(elsewhere.voiceKey).not.toBe(one.voiceKey);
  });
});

/* ------------------------------------------------------------------ c. off is inert */
describe('nothing typed leaves the device', () => {
  it('a field inside a label that is the unit is never part of what is sent', () => {
    const label = h(
      'label',
      {},
      'メモ',
      h('span', { contenteditable: 'true' }, '下書きの文'),
      h('textarea', {}, '書きかけの返事'),
      h('select', {}, h('option', {}, '選んだ語')),
      h('input', { value: '入力した語' }),
    );
    page(label);
    const u = findUnit(textIn(label, 'メモ'), { context });
    expect(u.element).toBe(label);
    expect(said(u).join('')).toBe('メモ');
  });

  it('a field inside a paragraph is never part of its sentence', () => {
    const p = h(
      'p',
      {},
      '説明の文は',
      h('span', { contenteditable: 'plaintext-only' }, '私の下書き'),
      'ここで終わる。',
    );
    page(p);
    const u = findUnit(textIn(p, '説明'), { offset: 1, context });
    expect(said(u)).toEqual(['説明の文はここで終わる。']);
    expect(u.text).not.toMatch(/下書き/);
  });

  it('a list of suggestions (datalist options) is never read', () => {
    const p = h('p', {}, '候補：', h('datalist', {}, h('option', {}, '私の検索語')), '三つ。');
    page(p);
    expect(said(findUnit(textIn(p, '候補'), { offset: 0, context })).join('')).not.toMatch(
      /検索語/,
    );
  });

  it('tapping inside a field finds no unit, and nor does tapping text inside a field’s own label part', () => {
    const editable = h('div', { contenteditable: '' }, h('span', {}, '入力中'));
    page(editable);
    expect(findUnit(textIn(editable, '入力中'), { context })).toBe(null);
  });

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

  it('what the learner wrote, shown as text, speaks on a tap and never from a resting pointer', () => {
    const mine = h('p', { class: 'chat-turn me' }, '昨日は雨でした。');
    const theirs = h('p', { class: 'chat-turn tutor' }, 'そうでしたか。');
    const said2 = h(
      'li',
      { class: 'speak-line', 'data-who': 'me' },
      h('span', { class: 'speak-said' }, '行きました。'),
    );
    const note = h('p', { class: 'record-note-segment' }, '覚えにくい語。');
    const marked = h('p', { 'data-ear-typed': '' }, '自分の文。');
    page(mine, theirs, said2, note, marked);
    for (const node of [mine, said2, note, marked])
      expect(findUnit(textIn(node, '。'), { offset: 0, context }).typed).toBe(true);
    expect(findUnit(textIn(theirs, 'そう'), { offset: 0, context }).typed).toBeFalsy();
    const { machine, calls, advance } = rig();
    const typed = { ...unit('昨日'), typed: true };
    machine.holdEar();
    machine.hover({ unit: typed, pointer: 'mouse' });
    advance(2000);
    expect(calls.speak).toHaveLength(0);
    expect(machine.click({ unit: typed, pointer: 'touch' })).toBe('consume');
    expect(calls.speak).toHaveLength(1);
  });
});

describe('the app’s own controls are never read as text', () => {
  it('a listen mark inside a sentence is masked, and the sentence’s place still lines up', () => {
    const p = h(
      'p',
      {},
      '雨が',
      h('button', { class: 'play-mark voice-say' }, '音'),
      '降っている。',
      h('button', {}, '聞く'),
      '晴れた。',
    );
    page(p);
    const u = findUnit(textIn(p, '降って'), { offset: 2, context });
    expect(said(u)).toEqual(['雨が降っている。']);
    expect(u.range).toMatchObject({
      startNode: textIn(p, '雨が'),
      startOffset: 0,
      endNode: textIn(p, '降って'),
      endOffset: 6,
    });
    const next = findUnit(textIn(p, '晴れた'), { offset: 0, context });
    expect(said(next)).toEqual(['晴れた。']);
    expect(next.range).toMatchObject({
      startNode: textIn(p, '晴れた'),
      startOffset: 0,
      endOffset: 4,
    });
  });

  it('a button inside a row is masked from the row’s word', () => {
    const word = h(
      'div',
      { class: 'word', role: 'button' },
      h('span', { class: 'base' }, '単なる'),
      h('button', { class: 'kp-listen' }, '音'),
    );
    page(word);
    const u = findUnit(textIn(word, '単なる'), { context });
    expect(said(u)).toEqual(['単なる']);
    expect(u.voiceKey).toBe('word:単なる');
  });

  it('the study card’s word: its reading, not the 音 button the voice layer puts beside it', () => {
    const card = h(
      'div',
      { class: 'kp-word' },
      h('span', { class: 'kp-term' }, '高学歴'),
      h('span', { class: 'kp-reading' }, 'こうがくれき'),
      h('span', { class: 'kp-pitch' }, '3'),
      h('span', { class: 'kp-badge' }, 'noun'),
      h('button', { id: 'kp-listen-word', class: 'kp-zoom-btn kp-listen' }, '音'),
    );
    page(card);
    for (const where of ['高学歴', 'こうがくれき']) {
      const u = findUnit(textIn(card, where), { offset: 0, context });
      expect(said(u)).toEqual(['こうがくれき']);
      expect(u.voiceKey).toBe('word:高学歴');
    }
  });

  it('a word button that stands as a block beside running text is its own unit, sent as its reading', () => {
    // Today's word: a flex button holding 成熟 and せいじゅく, beside a line about its radical
    const word = h(
      'button',
      { class: 'dw-word', display: 'flex' },
      h(
        'span',
        { class: 'dw-glyph' },
        h('span', { class: 'dw-k' }, '成'),
        h('span', { class: 'dw-k' }, '熟'),
      ),
      h('span', { class: 'dw-r' }, 'せいじゅく'),
    );
    const day = h(
      'div',
      { class: 'today-dayword', display: 'flex' },
      word,
      h('p', {}, 'The radical of 成 is 戈 (ほこづくり).'),
    );
    page(day);
    for (const where of ['成', 'せいじゅく']) {
      const u = findUnit(textIn(word, where), { offset: 0, context });
      expect(u.kind).toBe('element');
      expect(u.element).toBe(word);
      expect(said(u)).toEqual(['せいじゅく']);
      expect(u.voiceKey).toBe('word:成熟');
    }
  });

  it('a listen control the app labels with what it reads (the review card’s 音) reads that, never its glyph', () => {
    const say = h(
      'button',
      {
        id: 'card-say',
        class: 'say',
        display: 'flex',
        'data-voice-text': 'じどうしゃ',
        'data-voice-word': '自動車',
      },
      h(
        'svg',
        { 'aria-hidden': 'true', display: 'inline' },
        h('text', { display: 'inline' }, '音'),
      ),
    );
    const row = h(
      'div',
      { class: 'review-reading-row', display: 'flex' },
      h('div', { class: 'review-reading' }, 'じどうしゃ'),
      say,
    );
    page(row);
    const u = findUnit(textIn(say, '音'), { context });
    expect(u.element).toBe(say);
    expect(said(u)).toEqual(['じどうしゃ']);
    expect(u.voiceKey).toBe('word:自動車');
  });

  it('a listen button standing as a block (a flex item) reads the word it stands beside, never its own glyph', () => {
    const say = h(
      'button',
      { id: 'kp-listen-word', class: 'kp-zoom-btn kp-listen', display: 'block' },
      '音',
    );
    const word = h(
      'div',
      { class: 'kp-word', display: 'flex' },
      h('span', { class: 'kp-term' }, '高学歴'),
      h('span', { class: 'kp-reading' }, 'こうがくれき'),
      say,
    );
    page(word);
    const u = findUnit(textIn(say, '音'), { context });
    expect(said(u)).toEqual(['こうがくれき']);
    expect(u.voiceKey).toBe('word:高学歴');
  });

  it('a listen button in a row of marks reads the word one block up (the word box’s 音)', () => {
    const say = h('button', { id: 'mini-voice', class: 'mini-mark mini-voice' }, '音');
    const box = h(
      'div',
      { id: 'mini' },
      h(
        'div',
        { class: 'mini-word' },
        h('span', { class: 'mini-surface' }, '産業'),
        h('span', { class: 'mini-reading' }, 'さんぎょう'),
      ),
      h('div', { class: 'mini-marks' }, h('button', { class: 'mini-mark mini-brush' }, '筆'), say),
    );
    const band = h('div', { class: 'mini-band' }, box);
    page(band);
    const u = findUnit(textIn(say, '音'), { context });
    expect(u).not.toBe(null);
    expect(said(u).join('')).not.toMatch(/音|筆/);
    expect(said(u).join('')).toMatch(/産業|さんぎょう/);
  });

  it('a control tapped inside running text reads the sentence around it, without the control', () => {
    const p = h('p', {}, '今日は', h('button', { class: 'voice-say' }, '聞く'), '雨が降る。');
    page(p);
    expect(said(findUnit(textIn(p, '聞く'), { offset: 0, context }))).toEqual(['今日は雨が降る。']);
  });
});

describe('c. with the ear off and no Option key, a click is the app’s own', () => {
  const watched = (fields) => {
    const reads = [];
    const event = new Proxy(fields, {
      get(target, name) {
        reads.push(String(name));
        const value = target[name];
        if (typeof value === 'function')
          return () => {
            throw new Error(`the handler called ${String(name)}`);
          };
        return value;
      },
    });
    return { event, reads };
  };
  const quietMachine = () => {
    const machine = createEarMachine({
      speak: () => {
        throw new Error('spoke');
      },
      cannot: () => {
        throw new Error('asked');
      },
    });
    return new Proxy(machine, {
      get(target, name) {
        if (['display', 'mode', 'speaking', 'voice', 'reason'].includes(name)) return target[name];
        return () => {
          throw new Error(`the handler moved the ear: ${String(name)}`);
        };
      },
    });
  };
  it('reads only the Option key, finds no unit, prevents nothing, stops nothing', () => {
    const { event, reads } = watched({
      altKey: false,
      target: {},
      clientX: 10,
      clientY: 10,
      detail: 1,
      pointerType: 'mouse',
      preventDefault() {},
      stopPropagation() {},
      stopImmediatePropagation() {},
    });
    const verdict = earClick(event, {
      machine: quietMachine(),
      unitAt: () => {
        throw new Error('looked for a unit');
      },
      press: null,
      now: 0,
    });
    expect(verdict).toBe('pass');
    expect(reads).toEqual(['altKey']);
  });
  it('armed, a long press (the reader’s hold that saves a word) stays the app’s', () => {
    const machine = createEarMachine({
      speak: () => {
        throw new Error('spoke');
      },
      cannot: () => null,
    });
    machine.tapEar();
    const verdict = earClick(
      { altKey: false, target: {}, clientX: 5, clientY: 5, detail: 1, pointerType: 'touch' },
      { machine, unitAt: () => A, press: { at: 0, x: 5, y: 5, pointerType: 'touch' }, now: 650 },
    );
    expect(verdict).toBe('pass');
    expect(machine.display()).toBe('armed');
  });
  it('armed, a short tap on Japanese is the ear’s', () => {
    const spoken = [];
    const machine = createEarMachine({
      speak: (u) => {
        spoken.push(u.key);
        return { stop() {} };
      },
      cannot: () => null,
    });
    machine.tapEar();
    const verdict = earClick(
      { altKey: false, target: {}, clientX: 5, clientY: 5, detail: 1, pointerType: 'touch' },
      { machine, unitAt: () => A, press: { at: 0, x: 5, y: 5, pointerType: 'touch' }, now: 120 },
    );
    expect(verdict).toBe('consume');
    expect(spoken).toEqual(['雨']);
  });
});

describe('a study card’s front is never read by a resting pointer', () => {
  it('a unit on a card’s front is marked as the front', () => {
    const front = h('p', { class: 'review-cloze' }, '彼は＿＿を持っている。');
    const back = h('p', { class: 'review-example' }, '答えの文です。');
    page(front, back);
    const cardFront = (node) => {
      for (let at = node; at; at = at.parentNode) if (at === front) return true;
      return false;
    };
    expect(
      findUnit(textIn(front, '彼'), { offset: 0, context: { ...context, cardFront } }).front,
    ).toBe(true);
    expect(
      findUnit(textIn(back, '答え'), { offset: 0, context: { ...context, cardFront } }).front,
    ).toBeFalsy();
  });

  it('held on, a rest on the front and a tap on it on the phone ask nothing (the card acts); an armed tap and Option-click read it', () => {
    const { machine, calls, advance, handles } = rig();
    const front = { ...unit('持つ'), front: true };
    machine.holdEar();
    machine.hover({ unit: front, pointer: 'mouse' });
    advance(3000);
    expect(calls.speak).toHaveLength(0);
    expect(machine.click({ unit: front, pointer: 'touch' })).toBe('pass');
    expect(calls.speak).toHaveLength(0);
    machine.tapEar();
    machine.tapEar();
    expect(machine.click({ unit: front, pointer: 'mouse' })).toBe('consume');
    handles[0].done('done', null);
    expect(machine.click({ unit: front, pointer: 'mouse', alt: true })).toBe('consume');
    expect(calls.speak).toHaveLength(2);
  });
});

describe('on a card’s question face the only voice is the card’s own control (the lead’s ruling after the combine’s review, F1)', () => {
  const within = (outer, node) => {
    for (let at = node; at; at = at.parentNode) if (at === outer) return true;
    return false;
  };
  /** The voice layer's answer, faked: on `face`, the asked word and the control are open (where a control stands) and say
   * what the control says; anywhere else on the face nothing is open; off the face, null. */
  const asking = ({ face, asked = null, control = null, say = null }) => ({
    ...context,
    cardQuestion: (node) => {
      if (!within(face, node)) return null;
      const open = control ? [asked, control].find((at) => at && within(at, node)) || null : null;
      return { open, say: control ? say : null };
    },
  });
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
  const SAY = { text: 'こうがくれき', voiceKey: 'word:高学歴' };

  it('a face with no control of its own (a kanji with several readings, a word with no stored reading): every text on it is closed', () => {
    const front = h('div', { class: 'review-front' }, '一');
    const face = h('div', { class: 'review-face' }, front, h('p', {}, '思い出してください。'));
    page(face);
    const ctx = asking({ face });
    for (const node of [textIn(front, '一'), textIn(face, '思い出して'), face]) {
      const found = findUnit(node, { context: ctx });
      expect(found?.closed).toBe(true);
      expect(found.sentences).toEqual([]);
    }
  });

  it('with its control: the asked word says the control’s own text under its voice key (one clip); the rest of the sentence is closed', () => {
    const { target, sentence, control } = deckFace();
    const ctx = asking({ face: control.parentNode.parentNode, asked: target, control, say: SAY });
    const onWord = findUnit(textIn(target, '高学歴'), { context: ctx });
    expect(onWord.closed).toBeFalsy();
    expect(said(onWord)).toEqual(['こうがくれき']);
    expect(onWord.voiceKey).toBe('word:高学歴');
    expect(onWord.front).toBe(true);
    const onControl = findUnit(control, { context: ctx });
    expect(said(onControl)).toEqual(['こうがくれき']);
    expect(onControl.voiceKey).toBe('word:高学歴');
    expect(findUnit(textIn(sentence, '彼は'), { context: ctx })?.closed).toBe(true);
    expect(findUnit(textIn(sentence, 'の人だ'), { context: ctx })?.closed).toBe(true);
  });

  it('a control with nothing to say, or an app that cannot tell, leaves the face closed', () => {
    const { target, control, card } = deckFace();
    expect(
      findUnit(textIn(target, '高学歴'), {
        context: asking({ face: card, asked: target, control, say: null }),
      })?.closed,
    ).toBe(true);
    expect(
      findUnit(textIn(target, '高学歴'), {
        context: asking({ face: card, asked: target, control, say: { text: 'こうがくれき' } }),
      })?.closed,
    ).toBe(true);
    const failing = {
      ...context,
      cardQuestion: () => {
        throw new Error('the app’s own fault');
      },
    };
    expect(findUnit(textIn(target, '高学歴'), { context: failing })?.closed).toBe(true);
  });

  it('off a question face the ear reads as before', () => {
    const { card, above } = deckFace();
    const found = findUnit(textIn(above, '前の段落'), { context: asking({ face: card }) });
    expect(found.closed).toBeFalsy();
    expect(said(found)).toEqual(['前の段落です。']);
  });

  it('on a closed face Option-click and an armed tap are taken and say nothing; a plain click, a held tap and a held click are the app’s', () => {
    const { machine, calls } = rig();
    expect(machine.click({ unit: ear.CLOSED, pointer: 'mouse', alt: true })).toBe('consume');
    expect(machine.click({ unit: ear.CLOSED, pointer: 'touch', alt: true })).toBe('consume');
    expect(machine.click({ unit: ear.CLOSED, pointer: 'mouse' })).toBe('pass');
    machine.tapEar();
    expect(machine.click({ unit: ear.CLOSED, pointer: 'touch' })).toBe('consume');
    expect(machine.mode()).toBe('off');
    machine.holdEar();
    expect(machine.click({ unit: ear.CLOSED, pointer: 'touch' })).toBe('pass');
    expect(machine.click({ unit: ear.CLOSED, pointer: 'mouse' })).toBe('pass');
    machine.hover({ unit: ear.CLOSED, pointer: 'mouse' });
    expect(calls.speak).toHaveLength(0);
    expect(machine.click({ unit: ear.CLOSED, pointer: 'mouse', alt: true, dry: true })).toBe(
      'consume',
    );
    expect(calls.speak).toHaveLength(0);
  });

  it('the whole click: Option-click on the rest of the sentence is taken with nothing said; on the asked word it says the control’s text', () => {
    const { target, sentence, control, card } = deckFace();
    const ctx = asking({ face: card, asked: target, control, say: SAY });
    const { machine, calls } = rig();
    const click = (node) =>
      earClick(
        { altKey: true, target: node, clientX: 5, clientY: 5, detail: 1 },
        {
          machine,
          unitAt: () => findUnit(node, { context: ctx }),
          press: { at: 0, x: 5, y: 5, pointerType: 'mouse' },
          now: 100,
        },
      );
    expect(click(textIn(sentence, '彼は'))).toBe('consume');
    expect(calls.speak).toHaveLength(0);
    expect(click(textIn(target, '高学歴'))).toBe('consume');
    expect(calls.speak.map((u) => [said(u), u.voiceKey])).toEqual([
      [['こうがくれき'], 'word:高学歴'],
    ]);
  });

  it('the 読む chip: a selection that lies in, starts in, ends in or spans a question face is closed; one beside it is not', () => {
    const { target, sentence, control, card, above, below } = deckFace();
    // the control stands: even its asked word, open to Option-click, is never offered to the chip
    const ctx = asking({ face: card, asked: target, control, say: SAY });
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
    expect(ear.selectionClosed(range(word, word, word, all(word)), ctx)).toBe(true);
    expect(ear.selectionClosed(range(textIn(above, '前'), word, main, all(above, card)), ctx)).toBe(
      true,
    );
    expect(
      ear.selectionClosed(
        range(textIn(sentence, 'の人だ'), textIn(below, '後'), main, all(card, below)),
        ctx,
      ),
    ).toBe(true);
    expect(
      ear.selectionClosed(
        range(textIn(above, '前'), textIn(below, '後'), main, all(above, card, below)),
        ctx,
      ),
    ).toBe(true);
    expect(
      ear.selectionClosed(range(textIn(above, '前'), textIn(above, '前'), above, all(above)), ctx),
    ).toBe(false);
    expect(
      ear.selectionClosed(range(textIn(below, '後'), textIn(below, '後'), below, all(below)), ctx),
    ).toBe(false);
  });
});

describe('held on, on the phone, the app’s own controls act and are never spoken (the review’s B1, ruling R-a)', () => {
  it('a held tap on a control is the app’s and asks nothing; on Japanese text it speaks', () => {
    const { machine, calls } = rig();
    machine.holdEar();
    expect(machine.click({ unit: A, pointer: 'touch', control: true })).toBe('pass');
    expect(calls.speak).toHaveLength(0);
    expect(machine.display()).toBe('held');
    expect(machine.click({ unit: A, pointer: 'touch' })).toBe('consume');
    expect(calls.speak.map((u) => u.key)).toEqual(['雨']);
  });
  it('an armed tap and Option-click on a control still speak it', () => {
    const { machine, calls, handles } = rig();
    machine.tapEar();
    expect(machine.click({ unit: A, pointer: 'touch', control: true })).toBe('consume');
    handles[0].done('done', null);
    expect(machine.click({ unit: B, pointer: 'mouse', alt: true, control: true })).toBe('consume');
    expect(calls.speak.map((u) => u.key)).toEqual(['雨', '晴れ']);
  });
  it('a dry verdict (the sky asking as the finger lifts) changes nothing', () => {
    const { machine, calls } = rig();
    machine.tapEar();
    expect(machine.click({ unit: A, pointer: 'touch', dry: true })).toBe('consume');
    expect(machine.display()).toBe('armed');
    expect(calls.speak).toHaveLength(0);
    machine.holdEar();
    expect(machine.click({ unit: A, pointer: 'touch', control: true, dry: true })).toBe('pass');
    expect(machine.click({ unit: A, pointer: 'touch', dry: true })).toBe('consume');
    expect(calls.speak).toHaveLength(0);
  });
  it('the app’s controls: buttons, links, fields, tabs, folds, roles, click actions; a word of running text is not one', () => {
    const button = h('button', {}, h('span', {}, '学ぶ'));
    const link = h('a', { href: '#x' }, '戻る');
    const tab = h('div', { role: 'tab' }, '辞書');
    const fold = h('summary', {}, '記録');
    const row = h('div', { 'data-action': 'open.row' }, '1 枚 待っている');
    const word = h('span', { 'data-action': 'target.activate' }, '経済');
    const sentence = h('p', {}, word, '産業省によると、半導体だ。');
    const plain = h('p', {}, '今日は雨が降っている。');
    const own = h('button', { 'data-ear-own': '' }, '耳');
    page(button, link, tab, fold, row, sentence, plain, own);
    expect(appControlAt(textIn(button, '学ぶ'))).toBe(button);
    expect(appControlAt(textIn(link, '戻る'))).toBe(link);
    expect(appControlAt(textIn(tab, '辞書'))).toBe(tab);
    expect(appControlAt(textIn(fold, '記録'))).toBe(fold);
    expect(appControlAt(textIn(row, '待って'))).toBe(row);
    expect(appControlAt(textIn(word, '経済'))).toBe(null);
    expect(appControlAt(textIn(plain, '雨'))).toBe(null);
    expect(appControlAt(textIn(own, '耳'))).toBe(null);
  });
  it('the review’s keys: a click the keyboard or the app raised is never an ear tap, held on or armed', () => {
    const { machine, calls } = rig();
    machine.holdEar();
    const tap = (extra) =>
      earClick(
        {
          altKey: false,
          target: {},
          clientX: 5,
          clientY: 5,
          detail: 1,
          isTrusted: true,
          pointerType: 'touch',
          ...extra,
        },
        { machine, unitAt: () => A, press: null, now: 0 },
      );
    expect(tap({ detail: 0 })).toBe('pass');
    expect(tap({ isTrusted: false })).toBe('pass');
    machine.tapEar();
    machine.tapEar();
    expect(machine.display()).toBe('armed');
    expect(tap({ detail: 0, pointerType: 'mouse' })).toBe('pass');
    expect(calls.speak).toHaveLength(0);
  });
  it('touch or mouse is the pointer that went down: WebKit’s click after a touch says mouse', () => {
    const { machine, calls } = rig();
    machine.holdEar();
    const verdict = earClick(
      {
        altKey: false,
        target: {},
        clientX: 5,
        clientY: 5,
        detail: 1,
        isTrusted: true,
        pointerType: 'mouse',
      },
      { machine, unitAt: () => A, press: { at: 0, x: 5, y: 5, pointerType: 'touch' }, now: 100 },
    );
    expect(verdict).toBe('consume');
    expect(calls.speak.map((u) => u.key)).toEqual(['雨']);
  });
  it('a screen with no mark turns the ear off, silently', () => {
    const { machine } = rig();
    machine.holdEar();
    machine.rest();
    expect(machine.display()).toBe('off');
    expect(machine.reason()).toBe(null);
  });
});

describe('Escape stops the ear’s voice, and does nothing else then', () => {
  const key = (name, extra = {}) => {
    const reads = [];
    const event = new Proxy(
      { key: name, isComposing: false, ...extra },
      { get: (target, prop) => (reads.push(String(prop)), target[prop]) },
    );
    return { event, reads };
  };
  it('while the ear speaks, in any mode, Escape stops it and is the ear’s alone', () => {
    for (const setup of [(m) => m.tapEar(), (m) => m.holdEar(), () => {}]) {
      const { machine, handles } = rig();
      setup(machine);
      machine.speakNow(A);
      const mode = machine.mode();
      expect(earKey(key('Escape').event, { machine })).toBe('consume');
      expect(handles[0].stopped).toBe(true);
      expect(machine.voice()).toBe(false);
      expect(machine.mode()).toBe(mode);
    }
  });
  it('with no voice of the ear’s speaking, Escape and every other key are the app’s, untouched', () => {
    const { machine, calls } = rig();
    machine.holdEar();
    const esc = key('Escape');
    expect(earKey(esc.event, { machine })).toBe('pass');
    expect(esc.reads).toEqual(['key']);
    machine.speakNow(A);
    const other = key('Enter');
    expect(earKey(other.event, { machine })).toBe('pass');
    expect(other.reads).toEqual(['key']);
    expect(calls.stops).toEqual([]);
  });
  it('Escape while a Japanese input method is composing is the input’s', () => {
    const { machine } = rig();
    machine.speakNow(A);
    expect(earKey(key('Escape', { isComposing: true }).event, { machine })).toBe('pass');
    expect(machine.voice()).toBe(true);
  });
});

describe('the mark’s words and look', () => {
  const ja = (j) => j;
  const en = (_j, e) => e;
  // the words are the one vocabulary's (modules/voice-lines.mjs; tools/voice-lines.test.mjs holds them to the ruling)
  it('a name for assistive tools that says the state, in the interface language', () => {
    for (const state of ['off', 'armed', 'held', 'speaking']) {
      expect(earLabel(state, null, en)).toBe(voiceEarLabel(state)[1]);
      expect(earLabel(state, null, ja)).toBe(voiceEarLabel(state)[0]);
    }
    expect(earLabel('novoice', 'not-paired', en)).toBe(voiceEarLabel('novoice', 'not-paired')[1]);
    expect(earLabel('off', null, ja)).toMatch(/^耳/);
  });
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
  it('the voice layer’s own line stands for every reason (it knows when today’s limit resets); the label is the short form', () => {
    const en = (ja, english) => english;
    const plain = { line: (r) => `seam line for ${r}` };
    expect(noVoiceLine('request-rate-limit', en, plain)).toBe('seam line for request-rate-limit');
    expect(earLabel('novoice', 'request-rate-limit', en, plain)).toBe(
      voiceEarLabel('novoice', 'request-rate-limit')[1],
    );
    expect(noVoiceLine('day-budget', en, plain)).toBe('seam line for day-budget');
    expect(noVoiceLine('request-rate-limit', en)).toBe(voiceLineOf('request-rate-limit')[1]);
  });
  it('colours come from the look; the text marks never move the layout', () => {
    expect(EAR_CSS).toMatch(/\.ear-mark/);
    expect(EAR_CSS).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(EAR_CSS).not.toMatch(/rgba?\(/i);
    const unitRules = EAR_CSS.split('}').filter((rule) => /data-ear-unit|::highlight/.test(rule));
    expect(unitRules.length).toBeGreaterThan(0);
    for (const rule of unitRules)
      expect(rule).not.toMatch(
        /(^|[;{\s])(padding|border|margin|font-size|line-height|letter-spacing|width|height)\s*:/,
      );
    expect(EAR_CSS).toMatch(/prefers-reduced-motion/);
  });
});

/* ------------------------------------------------------------------ the re-check's N1, K2 and K3 (fix round 2) */
/** The sky as the page holds it: a host whose open shadow tree holds the engine's canvas; the host says which word it
 * drew under a point (sky/mount.mjs). `words(x, y, options)` answers for the host. */
function skyPage(words) {
  const canvas = h('canvas', { class: 'gl' });
  const wrap = h('div', { class: 'sky' }, canvas);
  const host = h('div', { id: 'bunki-sky' });
  const asked = [];
  host.earWordAt = (x, y, options) => {
    asked.push(options?.pointer);
    return words(x, y, options);
  };
  host.shadowRoot = { nodeType: 11, host, childNodes: [wrap], elementFromPoint: () => canvas };
  wrap.parentNode = host.shadowRoot;
  page(h('div', { id: 'drift-layer' }, host));
  // the document answers with the host, as a browser does for a point inside a shadow tree; the rest is what the ear's
  // search of the page uses (no caret there, no text on a layer above)
  const doc = {
    defaultView: { getComputedStyle: (el) => ({ display: el.style?.display || 'block' }) },
    elementFromPoint: () => host,
    elementsFromPoint: () => [host],
    caretPositionFromPoint: () => null,
    createElement: () => ({ textContent: '', remove() {} }),
    head: { append() {} },
  };
  return { doc, host, asked };
}

describe('the sky draws its words: the ear asks the sky which word stands under the point (N1)', () => {
  it('a word of the sky is one unit, sent as its reading, keyed as that word', () => {
    const { doc, host, asked } = skyPage(() => ({ text: '読み', reading: 'よみ', id: 'w12' }));
    const u = ear.unitAt?.(doc, 400, 300, { context });
    expect(u).toMatchObject({ kind: 'drawn', element: host, reading: 'よみ', control: true });
    expect(said(u)).toEqual(['よみ']);
    expect(u.voiceKey).toBe('word:読み');
    expect(asked).toEqual(['mouse']);
    // the same word again is the same unit (a second tap stops it; a rest asks once)
    expect(ear.unitAt(doc, 402, 301, { context }).key).toBe(u.key);
  });
  it('a finger is given the sky’s wider reach: the pointer is passed on', () => {
    const { doc, asked } = skyPage(() => ({ text: '希望', reading: 'きぼう', id: 'w3' }));
    ear.unitAt?.(doc, 10, 10, { pointer: 'touch', context });
    expect(asked).toEqual(['touch']);
  });
  it('a character, or a reading that is not kana, is sent as the text the sky shows', () => {
    const { doc } = skyPage(() => ({ text: '読', reading: '', id: 'k4' }));
    expect(said(ear.unitAt?.(doc, 1, 1, { context }))).toEqual(['読']);
    const odd = skyPage(() => ({ text: '行く', reading: 'iku', id: 'w9' }));
    expect(said(ear.unitAt?.(odd.doc, 1, 1, { context }))).toEqual(['行く']);
  });
  it('where the sky drew no word, there is nothing to say', () => {
    const { doc } = skyPage(() => null);
    expect(ear.unitAt?.(doc, 1, 1, { context }) ?? null).toBe(null);
  });
  it('held on, a finger’s tap on a sky word is the sky’s own (R-a); armed or with Option it is the ear’s', () => {
    const { doc } = skyPage(() => ({ text: '読み', reading: 'よみ', id: 'w12' }));
    const word = ear.unitAt?.(doc, 400, 300, { context });
    const { machine, calls } = rig();
    const tap = (pointerType, extra = {}) =>
      earClick(
        {
          altKey: false,
          target: { nodeType: 1, tagName: 'DIV', getAttribute: () => null },
          clientX: 400,
          clientY: 300,
          detail: 1,
          isTrusted: true,
          pointerType,
          ...extra,
        },
        {
          machine,
          unitAt: () => word,
          press: { at: 0, x: 400, y: 300, pointerType },
          now: 80,
          controlAt: () => null,
        },
      );
    machine.holdEar();
    expect(tap('touch')).toBe('pass');
    expect(calls.speak).toHaveLength(0);
    machine.tapEar();
    machine.tapEar();
    expect(machine.display()).toBe('armed');
    expect(tap('touch')).toBe('consume');
    expect(calls.speak.map((u) => u.sentences[0].text)).toEqual(['よみ']);
    expect(machine.display()).not.toBe('armed');
  });
});

/** The mount's own functions (sky/mount.mjs), lifted by name and run on a hand-built engine surface. */
function skyMount() {
  const sandbox = { window: {} };
  vm.runInNewContext(
    `${corridorDeclarations('sky/mount.mjs', ['sayable', 'OPTIONAL_AFTER_KANJI', 'KANA_SAID', 'formSaid', 'patternSaid', 'said', 'enginePick', 'lifted', 'sentenceAt', 'wordAt', 'earTakes', 'askEarFirst'])}
     this.sayable = sayable; this.wordAt = wordAt; this.askEarFirst = askEarFirst;`,
    sandbox,
  );
  return sandbox;
}
/** An engine surface (sky-world.js, sky-web.js, version 3) with three words drawn: 読み large, 希望 smaller behind it,
 * overlapping at x 100, and 行く apart; one grammar sign overhead (〜ため（に）) and a band name (i -1) beside it. */
function engine({ open = false, item = null, over = 0 } = {}) {
  const W = {
    ready: true,
    D: {
      words: [
        ['読み', 'よみ', 'reading', 5, []],
        ['希望', 'きぼう', 'hope', 3, []],
        ['行く', 'いく; ゆく', 'to go', 5, []],
      ],
      kanji: [['読', 'read', ['ドク'], ['よ.む'], 14, [], -1, '', 0, 1]],
      parts: [['言', 'ごんべん', 'say', -1]],
    },
    rd: ['よみ', 'きぼう', 'いく; ゆく'],
    hits: [1, 0, 2],
    // x, y, size, alpha, width per word, as drawn in the latest frame (CSS px inside the sky)
    vis: new Float32Array([100, 100, 30, 1, 60, 104, 98, 20, 1, 40, 300, 200, 20, 1, 40]),
    // grammar signs drawn in the latest frame: { i, x, y, w, s }; a band's name has i -1
    gHits: [
      { i: 7, x: 400, y: 300, w: 80, s: 19 },
      { i: -1, x: 600, y: 300, w: 80, s: 14 },
    ],
    gramById: new Map([[7, { i: 7, p: '〜ため（に）' }]]),
    web: {
      isOpen: () => open,
      pick: (x, y) =>
        item && Math.abs(x - 500) < 20 && Math.abs(y - 50) < 20 ? { t: 'i', item } : null,
      tap: (...args) => calls.push(args),
    },
  };
  const calls = [];
  return {
    W,
    S: { view: { over } },
    wrap: { getBoundingClientRect: () => ({ left: 10, top: 20 }) },
    calls,
  };
}

describe('the sky’s mount says which word it drew under a point, as its own tap would pick it (N1)', () => {
  it('the largest drawn word under the point (version 3: no W.hz), in page coordinates; its reading made sayable', () => {
    const m = skyMount();
    const sky = engine();
    expect(m.wordAt(sky, 110, 120, 'mouse')).toEqual({ text: '読み', reading: 'よみ', id: 'w0' });
    expect(m.wordAt(sky, 310, 220, 'mouse')).toEqual({ text: '行く', reading: 'いく', id: 'w2' });
    expect(m.wordAt(sky, 10 + 200, 20 + 300, 'mouse')).toBe(null);
    expect(m.sayable('～えん')).toBe('えん');
    expect(m.sayable('けっこん (する)')).toBe('けっこん');
  });
  it('a finger reaches as far as the engine lets it (14 px), a mouse 5 px', () => {
    const m = skyMount();
    const sky = engine();
    // 読み spans x 70–130 and y 81.4–118.6 inside the sky; 10 px below its foot
    expect(m.wordAt(sky, 10 + 100, 20 + 128.6, 'mouse')).toBe(null);
    expect(m.wordAt(sky, 10 + 100, 20 + 128.6, 'touch')?.text).toBe('読み');
  });
  it('an opened word’s family comes first, and while it is open the field behind it says nothing', () => {
    const m = skyMount();
    const sky = engine({ open: true, item: { kind: 'k', id: 0, text: '読' } });
    expect(m.wordAt(sky, 10 + 500, 20 + 50, 'mouse')).toEqual({
      text: '読',
      reading: '',
      id: 'k0',
    });
    expect(m.wordAt(sky, 110, 120, 'mouse')).toBe(null);
    const part = engine({ open: true, item: { kind: 'p', id: 0, text: '言' } });
    expect(m.wordAt(part, 10 + 500, 20 + 50, 'mouse')).toEqual({
      text: '言',
      reading: 'ごんべん',
      id: 'p0',
    });
  });
  it('version 3: a grammar sign overhead is picked before a word and said as its pattern; a band’s name is not', () => {
    const m = skyMount();
    const sky = engine();
    expect(m.wordAt(sky, 10 + 400, 20 + 300, 'mouse')).toEqual({
      text: 'ために',
      reading: 'ために',
      id: 'g7',
    });
    // a word drawn under the sign: the sign still comes first, as in the engine
    sky.W.vis.set([400, 300, 40, 1, 60], 5);
    expect(m.wordAt(sky, 10 + 400, 20 + 300, 'mouse')?.id).toBe('g7');
    expect(m.wordAt(sky, 10 + 600, 20 + 300, 'mouse')).toBe(null);
  });
  it('version 3: from above (the view over the ring past 0.3) nothing is picked; an opened family still is', () => {
    const m = skyMount();
    expect(m.wordAt(engine({ over: 0.31 }), 110, 120, 'mouse')).toBe(null);
    expect(m.wordAt(engine({ over: 0.31 }), 10 + 400, 20 + 300, 'mouse')).toBe(null);
    expect(m.wordAt(engine({ over: 0.3 }), 110, 120, 'mouse')?.text).toBe('読み');
    const family = engine({ over: 0.9, open: true, item: { kind: 'w', id: 2, text: '行く' } });
    expect(m.wordAt(family, 10 + 500, 20 + 50, 'mouse')?.text).toBe('行く');
  });
  it('the engine’s own pick is asked when the engine hands one out (W.pick)', () => {
    const m = skyMount();
    const sky = engine();
    const asked = [];
    sky.W.pick = (px, py, slop) => (asked.push([px, py, slop]), { t: 'w', i: 2 });
    expect(m.wordAt(sky, 110, 120, 'touch')?.text).toBe('行く');
    expect(asked).toEqual([[100, 100, 14]]);
  });
  it('on a lift, the ear is told the engine’s own pick for that event, not a second pick', () => {
    const m = skyMount();
    const sky = engine();
    const host = { earWordAt: (x, y, o) => m.wordAt(sky, x, y, o && o.pointer) };
    m.askEarFirst(sky);
    const seen = [];
    m.window.__BUNKI_EAR = {
      takes: (event) => (
        seen.push(host.earWordAt(event.clientX, event.clientY, { pointer: 'touch' })),
        false
      ),
    };
    // the engine picked 行く for this lift; at the same point the field shows 読み
    const up = { type: 'pointerup', clientX: 110, clientY: 120 };
    sky.W.web.tap({ t: 'w', i: 2 }, up);
    // and it picked nothing for this one, where 読み stands
    sky.W.web.tap(null, { type: 'pointerup', clientX: 110, clientY: 120 });
    expect(seen.map((one) => one && one.text)).toEqual(['行く', null]);
    // outside the ear's question the mount answers by the engine's rule again
    expect(host.earWordAt(110, 120, { pointer: 'touch' })?.text).toBe('読み');
    expect(sky.calls).toHaveLength(2);
  });
  it('the sky asks the ear before it acts on a lifted finger or a cancelled one; ear off, it acts on the same event as before', () => {
    const m = skyMount();
    const sky = engine();
    m.askEarFirst(sky);
    const up = { type: 'pointerup' };
    const cancel = { type: 'pointercancel' };
    const asked = [];
    m.window.__BUNKI_EAR = { takes: (event) => (asked.push(event), false) };
    sky.W.web.tap({ t: 'w', i: 0 }, up);
    sky.W.web.tap({ t: 'w', i: 0 }, cancel);
    // a lift on empty sky is asked too, so the click after it meets the same pick (fix round 3, S2)
    sky.W.web.tap(null, up);
    expect(sky.calls).toEqual([
      [{ t: 'w', i: 0 }, up],
      [{ t: 'w', i: 0 }, cancel],
      [null, up],
    ]);
    expect(asked).toEqual([up, cancel, up]);
    m.window.__BUNKI_EAR = { takes: () => true };
    sky.W.web.tap({ t: 'w', i: 0 }, up);
    // the engine runs its tap on a cancelled touch as well: one the ear would have taken opens nothing (S3)
    sky.W.web.tap({ t: 'w', i: 0 }, cancel);
    expect(sky.calls).toHaveLength(3);
    // any other way in (another event, or none) is the sky's without a question
    sky.W.web.tap({ t: 'w', i: 0 }, { type: 'click' });
    sky.W.web.tap({ t: 'w', i: 0 });
    expect(sky.calls).toHaveLength(5);
    // no ear in the page, or an ear that throws: the sky acts
    m.window.__BUNKI_EAR = {
      takes: () => {
        throw new Error('x');
      },
    };
    sky.W.web.tap({ t: 'w', i: 0 }, up);
    delete m.window.__BUNKI_EAR;
    sky.W.web.tap({ t: 'w', i: 0 }, up);
    expect(sky.calls).toHaveLength(7);
  });
});

describe('one language of states: the mark takes its colours from where it stands (K5, the print look)', () => {
  // the rule (lead, 2026-11-12): at rest the mark looks like the gate beside it, on any screen, the sky included; armed,
  // a red glyph on that plate, outlined in the same red; held on and speaking, the seal with its paper glyph; struck, the
  // rest ink with one line; the struck line under the bar, wrapped inside the screen
  const rule = (needle) => EAR_CSS.split('}').find((one) => one.includes(needle)) || '';
  it('at rest the mark reads the gate’s ink, plate and hairline (toneFor), the old colours only as fallbacks', () => {
    expect(rule('.ear-mark { --ear-ink')).toMatch(/--ear-ink: var\(--vt-ink, /);
    expect(rule('.ear-mark::before {')).toMatch(/border: 1px solid var\(--vt-line, /);
    expect(rule('.ear-mark::before {')).toMatch(/background: var\(--vt-fill, transparent\)/);
    expect(rule('.ear-mark .ear-glyph {')).toMatch(/color: var\(--vt-ink, /);
    // no screen keeps a colour of its own for the mark at rest: the sky's gate is read like any bar's
    expect(EAR_CSS).not.toMatch(/data-bunki-sky='1'\][^{]*\.ear-mark/);
    // at rest (only): the neighbour's plate wherever it draws it, its ::after included (F1); the states keep theirs
    expect(rule("html[data-ear='off'] .ear-mark::before")).toMatch(
      /background: var\(--vt-rest-fill, var\(--vt-fill, transparent\)\)/,
    );
    expect(rule("html[data-ear='off'] .ear-mark::before")).toMatch(
      /border-color: var\(--vt-rest-line, /,
    );
    expect(rule("html[data-ear='off'] .ear-mark .ear-glyph")).toMatch(
      /color: var\(--vt-rest-ink, /,
    );
    expect(EAR_CSS).not.toMatch(/data-ear='(armed|held|speaking|novoice)'[^{]*\{[^}]*--vt-rest-/);
  });
  it('armed: the red the tone chose, on the rest plate, outlined in it; held on and speaking: the seal and its ink', () => {
    expect(rule("html[data-ear='armed'] .ear-mark::before")).toMatch(
      /border-color: var\(--ear-red\); background: var\(--vt-fill, /,
    );
    expect(rule("html[data-ear='armed'] .ear-mark .ear-glyph")).toMatch(/color: var\(--ear-red\)/);
    expect(rule('.ear-mark { --ear-ink')).toMatch(/--ear-red: var\(--vt-red, var\(--red\)\)/);
    expect(rule('.ear-mark { --ear-ink')).toMatch(/--ear-seal: var\(--vt-seal, /);
    expect(rule("html:is([data-ear='held'], [data-ear='speaking']) .ear-mark::before")).toMatch(
      /background: var\(--ear-seal\)/,
    );
    expect(rule("html:is([data-ear='held'], [data-ear='speaking']) .ear-mark .ear-glyph")).toMatch(
      /color: var\(--ear-seal-ink\)/,
    );
    expect(rule('.ear-mark .ear-rings path {')).toMatch(/stroke: var\(--ear-seal\)/);
  });
  it('struck: the rest ink; its line fixed under the bar, wrapped, 16 px inside the screen on each side', () => {
    expect(rule("html[data-ear='novoice'] .ear-mark .ear-glyph")).toMatch(/color: var\(--vt-ink, /);
    const why = rule('.ear-why {');
    expect(why).toMatch(/position: fixed/);
    expect(why).toMatch(/max-width: calc\(100vw - 32px\)/);
    expect(why).toMatch(/white-space: normal/);
    expect(why).toMatch(/color: var\(--vt-why-ink, /);
    expect(why).toMatch(/background: var\(--vt-plate, /);
  });
});

describe('the choice of colours (chooseTone): from what is there, the look’s own reds, to the floors', () => {
  const hex = (h) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
    1,
  ];
  const pass = (t) => ({
    rest: contrast(t.restInk, t.plate),
    armed: contrast(t.red, t.plate),
    seal: contrast(t.seal, t.ground),
    sealInk: contrast(t.sealInk, t.seal),
    wait: contrast(t.waitInk, t.plate),
    why: contrast(t.whyInk, t.plate),
  });
  it('yoru under the print look: the bar is pale khaki and its own red is a deep one; the look’s coral never wins there', () => {
    // what the browser reported on the merged head (2026-11-12): the bar, the gate's ink, the bar's and the page's reds
    const bar = [171, 150, 106, 1];
    const t = chooseTone({
      ground: bar,
      plate: bar,
      ink: hex('#121c36'),
      reds: [hex('#450a05'), hex('#ef8079'), hex('#a02a1e'), hex('#ef8079')],
      papers: [hex('#1d2645'), hex('#f4ecd9'), hex('#131a30')],
    });
    const r = pass(t);
    expect(r.rest).toBeGreaterThanOrEqual(FLOOR.rest);
    expect(r.armed).toBeGreaterThanOrEqual(FLOOR.active);
    expect(r.seal).toBeGreaterThanOrEqual(FLOOR.plate);
    expect(r.sealInk).toBeGreaterThanOrEqual(FLOOR.active);
    expect(r.wait).toBeGreaterThanOrEqual(FLOOR.rest);
    expect(r.why).toBeGreaterThanOrEqual(FLOOR.text);
    expect(t.red).toEqual(hex('#450a05'));
  });
  it('a night card on a dark ground takes the light red with a dark glyph; a pale card the deep red with a paper glyph', () => {
    const navy = hex('#262e4b');
    const dark = chooseTone({
      ground: navy,
      plate: navy,
      ink: hex('#bebab0'),
      reds: [hex('#a02a1e'), hex('#ef8079')],
      papers: [hex('#1d2645'), hex('#f4ecd9')],
    });
    expect(dark.seal).toEqual(hex('#ef8079'));
    expect(contrast(dark.sealInk, dark.seal)).toBeGreaterThanOrEqual(FLOOR.active);
    const paper = hex('#f7f3e6');
    const pale = chooseTone({
      ground: paper,
      plate: paper,
      ink: hex('#4a453a'),
      reds: [hex('#a02a1e'), hex('#ef8079')],
      papers: [hex('#1d2645'), hex('#f4ecd9')],
    });
    expect(pale.seal).toEqual(hex('#a02a1e'));
    expect(luminance(pale.sealInk)).toBeGreaterThan(luminance(pale.seal));
    expect(contrast(pale.sealInk, pale.seal)).toBeGreaterThanOrEqual(FLOOR.active);
  });
  it('a rest ink that would sink under 3:1 is lifted to the look’s nearest ink; one that holds is kept', () => {
    const paper = hex('#f7f3e6');
    const faint = chooseTone({
      ground: paper,
      plate: paper,
      ink: hex('#e2bd6c'),
      reds: [hex('#a02a1e')],
      papers: [hex('#f4ecd9'), hex('#1d2645')],
    });
    expect(contrast(faint.restInk, paper)).toBeGreaterThanOrEqual(FLOOR.rest);
    const held = chooseTone({
      ground: paper,
      plate: paper,
      ink: hex('#4a453a'),
      reds: [hex('#a02a1e')],
      papers: [],
    });
    expect(held.restInk.slice(0, 3)).toEqual(hex('#4a453a').slice(0, 3));
  });
  it('colours as browsers compute them are read (rgb, rgba, hex)', () => {
    expect(rgbaOf('rgb(1, 2, 3)')).toEqual([1, 2, 3, 1]);
    expect(rgbaOf('rgba(1, 2, 3, 0.5)')).toEqual([1, 2, 3, 0.5]);
    expect(rgbaOf('rgb(1 2 3 / 50%)')).toEqual([1, 2, 3, 0.5]);
    expect(rgbaOf('#ef8079')).toEqual([239, 128, 121, 1]);
    expect(rgbaOf('transparent')).toEqual([0, 0, 0, 0]);
  });
  it('the neighbour’s plate is read wherever it draws it, what is painted on top first: ::after, ::before, its own box', () => {
    // the first screen's gate draws its plate with ::after (a paper fill and a hairline); a bar's gate only a hairline
    const none = {
      backgroundColor: 'rgba(0, 0, 0, 0)',
      borderTopWidth: '0px',
      borderTopColor: 'rgb(0, 0, 0)',
    };
    const sky = {
      backgroundColor: 'rgba(246, 241, 230, 0.7)',
      borderTopWidth: '0.5px',
      borderTopColor: 'rgba(35, 48, 63, 0.46)',
    };
    expect(ear.plateOf([sky, null, none])).toEqual({
      fill: 'rgba(246, 241, 230, 0.7)',
      line: 'rgba(35, 48, 63, 0.46)',
    });
    const hairline = { ...none, borderTopWidth: '0.5px', borderTopColor: 'rgba(52, 53, 55, 0.46)' };
    expect(ear.plateOf([hairline, null, none])).toEqual({
      fill: 'transparent',
      line: 'rgba(52, 53, 55, 0.46)',
    });
    const before = { ...none, backgroundColor: 'rgb(1, 2, 3)' };
    const own = { ...none, backgroundColor: 'rgb(9, 9, 9)' };
    expect(ear.plateOf([null, before, own]).fill).toBe('rgb(1, 2, 3)');
    expect(ear.plateOf([sky, before, own]).fill).toBe('rgba(246, 241, 230, 0.7)');
    expect(ear.plateOf([null, null, own])).toEqual({ fill: 'rgb(9, 9, 9)', line: null });
    // the plate read that way is the rest's only: the states' own colours stay as they were (the lead's ruling)
    const paper = hex('#f7f3e6');
    const base = {
      ...chooseTone({ ground: paper, plate: paper, ink: hex('#4a453a'), reds: [hex('#a02a1e')] }),
      fill: 'transparent',
      line: null,
    };
    expect(ear.toneVars(base)).not.toHaveProperty('--vt-rest-fill');
    const rested = ear.toneVars({
      ...base,
      rest: { fill: sky.backgroundColor, line: sky.borderTopColor, ink: hex('#23303f') },
    });
    expect(rested['--vt-rest-fill']).toBe(sky.backgroundColor);
    expect(rested['--vt-rest-line']).toBe(sky.borderTopColor);
    expect(rested['--vt-fill']).toBe('transparent');
  });
  it('a tone applied again with nothing changed writes nothing (F2: no write wakes the page’s rescan)', () => {
    const props = new Map();
    let writes = 0;
    const target = {
      style: {
        getPropertyValue: (name) => props.get(name) ?? '',
        setProperty: (name, value) => {
          writes += 1;
          props.set(name, value);
        },
      },
    };
    const paper = hex('#f7f3e6');
    const t = {
      ...chooseTone({ ground: paper, plate: paper, ink: hex('#4a453a'), reds: [hex('#a02a1e')] }),
      fill: 'transparent',
      line: null,
    };
    ear.applyTone(target, t);
    const first = writes;
    expect(first).toBeGreaterThan(0);
    ear.applyTone(target, t);
    expect(writes).toBe(first);
  });
});

describe('the ear’s own time limit says the voice took too long, not that the server is busy (K3)', () => {
  const ja = (j) => j;
  const en = (_j, e) => e;
  it('its own reason, its own plain line, in both languages', () => {
    expect(ear.EAR_SLOW).toBeTruthy();
    // the ear's limit is "too slow" (C5), the same cause as the client's own time limit, in the line and the label
    expect(noVoiceLine(ear.EAR_SLOW, en)).toBe(voiceLineOf('voice-timeout')[1]);
    expect(noVoiceLine(ear.EAR_SLOW, ja)).toBe(voiceLineOf('voice-timeout')[0]);
    expect(earLabel('novoice', ear.EAR_SLOW, en)).toBe(
      voiceEarLabel('novoice', 'voice-timeout')[1],
    );
    expect(noVoiceLine(ear.EAR_SLOW, en)).not.toMatch(/busy/i);
    // "busy" stays the server's own word (a 503)
    expect(noVoiceLine('voice-unavailable', en)).toMatch(/busy/i);
    expect(noVoiceLine('voice-unavailable', en)).not.toBe(noVoiceLine(ear.EAR_SLOW, en));
  });
});

describe('words of running text that open a lookup are text for the ear (K2)', () => {
  it('a .japanese-lookup-word span is no control: held on, a finger’s tap on it speaks', () => {
    const word = h(
      'span',
      {
        class: 'japanese-lookup-word',
        lang: 'ja',
        'aria-haspopup': 'dialog',
        'data-lookup-text': '経済',
      },
      '経済',
    );
    const sentence = h('p', {}, word, 'が伸びている。');
    page(sentence);
    expect(appControlAt(textIn(word, '経済'))).toBe(null);
  });
});

/* ------------------------------------------------------------------ where the marks stand */
describe('where the ear’s marks stand: beside every gate, and a bar drawn again wears its old mark', () => {
  // A page of bars. Each bar is a row of nodes; a node knows its row, its next neighbour and whether its row is on the page.
  function stage() {
    const rows = new Set();
    const made = [];
    const node = (fields) => {
      const attrs = new Map();
      const self = {
        row: null,
        ...fields,
        getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
        setAttribute: (name, value) => attrs.set(name, String(value)),
        get isConnected() {
          return !!self.row && rows.has(self.row);
        },
        get parentElement() {
          return self.row;
        },
        get nextElementSibling() {
          const at = self.row ? self.row.kids.indexOf(self) : -1;
          return at >= 0 ? (self.row.kids[at + 1] ?? null) : null;
        },
        after(other) {
          if (other.row) other.row.kids.splice(other.row.kids.indexOf(other), 1);
          self.row.kids.splice(self.row.kids.indexOf(self) + 1, 0, other);
          other.row = self.row;
        },
      };
      return self;
    };
    const plain = { contains: () => false };
    const make = () => {
      const spot = node({ classList: { contains: (name) => name === 'ear-spot' } });
      made.push(spot);
      return spot;
    };
    /** A bar of a kind (sky, bar or sheet) on the page: its gate, then one more control. */
    const bar = (kind) => {
      const row = {
        kids: [],
        matches: (selector) => selector === '.sheet-bar' && kind === 'sheet',
      };
      const gate = node({ id: kind === 'sky' ? 'ginga-symbol' : '', classList: plain });
      const search = node({ id: 'search', classList: plain });
      for (const kid of [gate, search]) {
        kid.row = row;
        row.kids.push(kid);
      }
      rows.add(row);
      return { row, gate, search, mark: () => gate.nextElementSibling };
    };
    return { bar, drop: (b) => rows.delete(b.row), make, made };
  }
  const home = (spot) => spot.getAttribute('data-ear-home');

  it('a gate with no mark takes a new one, right after the gate, named for where it stands', () => {
    const { bar, make, made } = stage();
    const marks = new Set();
    const sky = bar('sky');
    const room = bar('bar');
    const sheet = bar('sheet');
    ear.placeMarks([sky.gate, room.gate, sheet.gate], marks, make);
    expect(made).toHaveLength(3);
    expect(marks.size).toBe(3);
    expect([sky, room, sheet].map((b) => home(b.mark()))).toEqual(['sky', 'bar', 'sheet']);
    for (const b of [sky, room, sheet]) expect(b.row.kids).toEqual([b.gate, b.mark(), b.search]);
    expect(ear.gateHome(sky.gate)).toBe('sky');
    expect(ear.gateHome(room.gate)).toBe('bar');
    expect(ear.gateHome(sheet.gate)).toBe('sheet');
  });

  it('a gate that has its mark is left as it is', () => {
    const { bar, make, made } = stage();
    const marks = new Set();
    const room = bar('bar');
    ear.placeMarks([room.gate], marks, make);
    const first = room.mark();
    ear.placeMarks([room.gate], marks, make);
    ear.placeMarks([room.gate], marks, make);
    expect(room.mark()).toBe(first);
    expect(made).toHaveLength(1);
    expect(room.row.kids).toHaveLength(3);
  });

  it('a bar drawn again wears the mark its old bar had; eight redraws make no second mark', () => {
    const { bar, drop, make, made } = stage();
    const marks = new Set();
    let room = bar('bar');
    ear.placeMarks([room.gate], marks, make);
    const first = room.mark();
    for (let redraw = 0; redraw < 8; redraw += 1) {
      drop(room);
      room = bar('bar');
      expect(room.mark()).toBe(room.search);
      ear.placeMarks([room.gate], marks, make);
      expect(room.mark()).toBe(first);
      expect(first.isConnected).toBe(true);
    }
    expect(made).toHaveLength(1);
    expect(marks.size).toBe(1);
  });

  it('two bars at once keep one mark each: each bar drawn again takes back its own', () => {
    const { bar, drop, make, made } = stage();
    const marks = new Set();
    let room = bar('bar');
    let sheet = bar('sheet');
    ear.placeMarks([room.gate, sheet.gate], marks, make);
    const ofRoom = room.mark();
    const ofSheet = sheet.mark();
    expect(ofRoom).not.toBe(ofSheet);
    // the page's bar is drawn again under the sheet
    drop(room);
    room = bar('bar');
    ear.placeMarks([room.gate, sheet.gate], marks, make);
    expect(room.mark()).toBe(ofRoom);
    expect(sheet.mark()).toBe(ofSheet);
    // both at once
    drop(room);
    drop(sheet);
    room = bar('bar');
    sheet = bar('sheet');
    ear.placeMarks([sheet.gate, room.gate], marks, make);
    expect(room.mark()).toBe(ofRoom);
    expect(sheet.mark()).toBe(ofSheet);
    expect(made).toHaveLength(2);
    expect([home(ofRoom), home(ofSheet)]).toEqual(['bar', 'sheet']);
  });

  it('a mark never moves to a bar of another kind: the sheet’s spare is not given to a room’s bar', () => {
    const { bar, drop, make, made } = stage();
    const marks = new Set();
    const sheet = bar('sheet');
    ear.placeMarks([sheet.gate], marks, make);
    const ofSheet = sheet.mark();
    drop(sheet);
    const room = bar('bar');
    ear.placeMarks([room.gate], marks, make);
    expect(room.mark()).not.toBe(ofSheet);
    expect(home(room.mark())).toBe('bar');
    expect(home(ofSheet)).toBe('sheet');
    expect(made).toHaveLength(2);
    // and the sheet's mark, which no gate took, is no longer held
    expect(marks.has(ofSheet)).toBe(false);
    expect(marks.size).toBe(1);
  });

  it('a mark no gate takes is let go, and the next bar gets a new one', () => {
    const { bar, drop, make, made } = stage();
    const marks = new Set();
    const room = bar('bar');
    ear.placeMarks([room.gate], marks, make);
    const first = room.mark();
    // a screen with no bar (the review card)
    drop(room);
    ear.placeMarks([], marks, make);
    expect(marks.size).toBe(0);
    const next = bar('bar');
    ear.placeMarks([next.gate], marks, make);
    expect(next.mark()).not.toBe(first);
    expect(made).toHaveLength(2);
    expect(marks.size).toBe(1);
  });

  it('the gates it looks for are the first screen’s and each bar’s', () => {
    expect(ear.EAR_GATES).toBe(
      '#ginga-symbol, :is(#app > .chrome, #sheet > .sheet-bar) > .bar-gate',
    );
  });
});
