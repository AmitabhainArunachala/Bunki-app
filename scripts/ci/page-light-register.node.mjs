// Detached rendering and synthetic anchors. Browser geometry belongs to the accompanying walk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mountPageLight } from '../../prototypes/corridor/modules/page-light.mjs';

const css = readFileSync(
  new URL('../../prototypes/corridor/rooms/page-light.css', import.meta.url),
  'utf8',
);
const moving = css.includes('@keyframes pl-register');
const anchor = (passage, left, surface, right, reading, index) => ({
  passage,
  quote: left + surface + right,
  offset: left.length,
  surface,
  word: surface,
  reading,
  index,
  count: 1,
  nth: 0,
});
const first = {
  key: 'private-key',
  relation: 'reading',
  sourceTitle: '初めの出典',
  targetTitle: '別の出典',
  title: ['二つの読み', 'Two readings'],
  note: ['隣の語にも注目。', 'Look beside the words.'],
  origin: anchor('private-first', '街から街へ。𠮷野のか\u3099', '街', 'を歩く。', 'まち', 11),
  target: anchor('private-second', '北野の異人館', '街', 'を通る。', 'がい', 57),
  evidence: { origin: 'confused' },
};
const second = {
  ...first,
  key: 'further',
  relation: 'repeat',
  title: null,
  note: null,
  target: anchor('private-third', '', '街', 'は朝からにぎやかだった。', 'まち', 0),
};
const all = (n) => [n, ...n.children.flatMap(all)];
const byClass = (n, name) =>
  all(n).filter((el) => el.getAttribute('class')?.split(' ').includes(name));
const byId = (n, id) => all(n).find((el) => el.id === id);

class Part {
  constructor(tag, doc) {
    this.tag = tag;
    this.ownerDocument = doc;
    this.children = [];
    this.events = new Map();
    this.attrs = {};
    this.style = {
      setProperty(k, v) {
        this[k] = String(v);
      },
    };
    this.text = '';
    this.writes = 0;
  }
  set textContent(value) {
    this.text = String(value);
    this.children = [];
    this.writes++;
  }
  get textContent() {
    return this.text + this.children.map((n) => n.textContent).join('');
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  appendChild(n) {
    this.append(n);
    return n;
  }
  replaceChildren(...nodes) {
    this.children = [...nodes];
  }
  get id() {
    return this.attrs.id;
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  getAttribute(k) {
    return this.attrs[k] ?? null;
  }
  addEventListener(k, f) {
    this.events.set(k, f);
  }
  removeEventListener(k, f) {
    if (this.events.get(k) === f) this.events.delete(k);
  }
  fire(k = 'click', extra = {}) {
    this.events.get(k)?.({ target: this, currentTarget: this, ...extra });
  }
  querySelector(q) {
    return byClass(this, q.slice(1))[0] ?? null;
  }
  matches(q) {
    return q === ':focus-visible' && this.ownerDocument.keyboard;
  }
  focus(init) {
    Object.assign(this.ownerDocument, { active: this, init });
  }
  scrollIntoView(init) {
    this.ownerDocument.scroll.push([this, init]);
  }
}
function mount(extra = {}) {
  const doc = {
    keyboard: false,
    scroll: [],
    createElement(tag) {
      return new Part(tag, this);
    },
    createTextNode(text) {
      const n = new Part('text', this);
      n.textContent = text;
      return n;
    },
  };
  const host = doc.createElement('host');
  const events = [],
    states = [];
  const controller = mountPageLight(host, {
    language: 'en',
    intent: 'fresh',
    leaves: [first, second],
    personalized: true,
    onChange: (state) => states.push(state),
    onClose: () => events.push(['close']),
    openOccurrence: (a, id) => events.push(['read', a, id]),
    listen: (a, node) => events.push(['listen', a, node]),
    stop: () => events.push(['stop']),
    ...extra,
  });
  return {
    doc,
    host,
    events,
    states,
    controller,
    root: () => host.children[0],
    id: (name) => byId(host, 'page-light-' + name),
    rows: (name) => byClass(host, 'pl-' + name),
  };
}

for (const language of ['en', 'ja']) {
  test(language + ' seals every answer and affordance until this pair is confirmed', () => {
    let send;
    const p = mount({
      language,
      confirmPage: (_, commit) => {
        send = commit;
      },
    });
    const plain = () => {
      const [q] = p.rows('first');
      assert.equal(q.textContent, first.target.quote);
      assert.equal(q.getAttribute('lang'), 'ja');
      assert.equal(q.children.length, 0);
      assert.equal(p.root().getAttribute('data-page'), 'plain');
      assert.equal(p.root().getAttribute('data-light-entry'), null);
      assert.deepEqual(
        all(p.host)
          .filter((x) => x.tag === 'button')
          .map((x) => x.id),
        ['page-light-back', 'page-light-show'],
      );
      const copy = all(p.host).map((n) => [n === q ? '' : n.text, n.attrs, n.style]);
      assert.doesNotMatch(
        JSON.stringify(copy),
        /隣|注目|出典|読み$|𠮷|街|がい|まち|private-|confused|readings|uncertain|before the word|pl-kana|pl-mark|pl-field|pl-note|pl-reason|pl-gloss/iu,
      );
      assert.equal(p.events.length, 0);
    };
    plain();
    const show = p.id('show');
    show.fire();
    plain();
    send({ ...first, target: { ...first.target, reading: 'まち' } });
    plain();
    send(first);
    assert.equal(p.root().getAttribute('data-page'), 'pair');
    assert.equal(p.root().getAttribute('data-light-entry') !== null, moving);
    assert.equal(p.doc.active, p.rows('sentence')[0]);
    assert.equal(p.doc.init.preventScroll, true);
    assert.deepEqual(
      p.doc.scroll.map(([n, init]) => [n === p.root(), init.block]),
      [[true, 'start']],
    );
    assert.equal(p.rows('reason').length, 1);
    assert.equal(p.id('title').textContent, first.title[language === 'ja' ? 0 : 1]);
    assert.equal(p.rows('note')[0].textContent, first.note[language === 'ja' ? 0 : 1]);
    assert.equal(p.events.length, 0);
    show.fire();
    assert.equal(p.rows('kana').length, 2);
    p.doc.keyboard = true;
    p.id('next').fire();
    send(second);
    assert.equal(p.doc.active, p.rows('first')[0]);
    assert.equal(p.doc.scroll.at(-1)[0], p.doc.active);
    assert.equal(p.doc.scroll.at(-1)[1].block, 'nearest');
    assert.equal(p.rows('first')[0].textContent, second.target.quote);
    assert.equal(p.rows('kana').length + p.rows('mark').length + p.rows('reason').length, 0);
    assert.deepEqual(p.events, [['stop']]);
    p.controller.destroy();
    send(first);
    assert.equal(p.host.children.length, 0);
  });
}

test('same glyph, different readings, exact repeated and non-BMP context in both orders', () => {
  for (const [left, right] of [
    [first.origin, first.target],
    [first.target, first.origin],
  ]) {
    const p = mount({ intent: 'compare', leaves: [{ ...first, origin: left, target: right }] });
    assert.equal(p.rows('device')[0].getAttribute('aria-hidden'), 'true');
    assert.equal(p.rows('reason').length, 0);
    assert.deepEqual(
      p.rows('kana').map((n) => n.textContent),
      [left.reading, right.reading],
    );
    assert.deepEqual(
      p.rows('sentence').map((n) => n.textContent),
      [left.quote, right.quote],
    );
    for (const [i, a] of [left, right].entries()) {
      const pre = p.rows('pre')[i],
        post = p.rows('post')[i];
      assert.equal(pre.textContent, a.quote.slice(0, a.offset));
      assert.equal(post.textContent, a.quote.slice(a.offset + a.surface.length));
      assert.equal(p.rows('glyph')[i].textContent, a.surface);
      assert.equal(p.rows('before')[i].textContent.length, a.offset);
      assert.equal(p.rows('mark')[i].textContent, a.surface);
      assert.equal(p.rows('reading')[i].textContent, '（' + a.reading + '）');
      assert.deepEqual(
        pre.children.map((n) => n.style['--pl-order']),
        pre.children.map((_, j) => String(-j)),
      );
      if (a === first.origin) {
        assert.equal(pre.children.at(-1).textContent, 'か\u3099');
        assert.equal(pre.children.filter((n) => n.textContent === '𠮷').length, 1);
      }
      const side = i === 0 ? 'origin' : 'target';
      const leaf = p.rows('leaf')[i];
      const hear = byId(leaf, 'page-light-listen-' + side);
      const read = byId(leaf, 'page-light-read-' + side);
      assert.equal(hear.getAttribute('aria-describedby'), leaf.getAttribute('aria-labelledby'));
      assert.equal(read.getAttribute('aria-describedby'), hear.getAttribute('aria-describedby'));
      for (const id of hear.getAttribute('aria-describedby').split(' '))
        assert.ok(byId(leaf, id).textContent);
      hear.fire();
      assert.deepEqual(p.events.at(-1), ['listen', a, hear]);
      hear.textContent = 'Stop';
      assert.equal(hear.getAttribute('aria-label'), null);
      read.fire();
      assert.deepEqual(p.events.at(-1), ['read', a, read.id]);
    }
    p.id('back').fire();
    assert.deepEqual(p.events.slice(-2), [['stop'], ['close']]);
    p.controller.destroy();
  }
});

test('the extract is bounded, a sentence edge stays empty and the real text stays complete', () => {
  const quote = '異なる世界観の間に'.repeat(8);
  const word = '𠮷野の道';
  const origin = anchor('a', quote, word, 'を行く。'.repeat(30), 'よしののみち', 98);
  const p = mount({ intent: 'trace', leaves: [{ ...second, origin }] });
  const [strip] = p.rows('strip');
  assert.equal(p.rows('pre')[0].textContent, quote.slice(-32));
  assert.equal(p.rows('post')[0].textContent, 'を行く。'.repeat(8));
  assert.equal(p.rows('sentence')[0].textContent, origin.quote);
  assert.equal(p.rows('glyph')[0].textContent, word);
  assert.equal(byClass(strip, 'pl-unit').length, 64);
  assert.equal(p.rows('left')[1].getAttribute('data-edge'), '');
  assert.equal(p.rows('pre')[1].textContent, '');
  assert.equal(p.rows('left')[0].getAttribute('data-edge'), null);
  p.controller.destroy();
});

test('one status update per region, one active station, exact return and no shifted answer', () => {
  const p = mount({ intent: 'compare' });
  const range = p.id('align'),
    notice = p.id('align-notice'),
    stations = p.rows('station');
  assert.equal(range.getAttribute('aria-describedby'), notice.id);
  assert.equal(notice.getAttribute('role'), 'status');
  assert.equal(notice.getAttribute('aria-live'), 'polite');
  for (const [align, zone, count] of [
    [50, 1, 1],
    [34, 1, 1],
    [33, 0, 2],
    [0, 0, 2],
    [67, 2, 3],
    [100, 2, 3],
  ]) {
    range.value = String(align);
    range.fire('input');
    assert.equal(p.states.at(-1).align, align);
    assert.equal(p.root().style['--pl-light'], align + '%');
    assert.equal(p.root().style['--pl-shift'], String((50 - align) / 50));
    assert.equal(p.root().getAttribute('data-light-region'), ['before', 'word', 'after'][zone]);
    assert.equal(notice.writes, count);
    assert.equal(range.getAttribute('aria-valuetext'), notice.textContent);
    assert.deepEqual(
      stations.map((n) => n.getAttribute('aria-pressed')),
      [0, 1, 2].map((n) => String(zone === n)),
    );
  }
  stations[2].fire();
  assert.equal(p.id('align').value, '85');
  const state = p.states.at(-1);
  const restored = mount({
    intent: 'compare',
    leaves: [second, first],
    state,
    focusId: 'page-light-read-target',
  });
  assert.equal(restored.doc.active, restored.id('read-target'));
  assert.equal(restored.doc.scroll.length, 0);
  assert.equal(restored.root().getAttribute('data-light-entry'), null);
  assert.equal(restored.id('align').value, '85');
  assert.equal(restored.states.at(-1).index, 1);
  assert.deepEqual(
    restored.rows('kana').map((x) => x.textContent),
    ['まち', 'がい'],
  );
  for (const leaves of [
    [first, first],
    [{ ...first, target: { ...first.target, reading: 'まち' } }],
  ]) {
    const stale = mount({ intent: 'compare', leaves, state });
    assert.equal(stale.root().getAttribute('data-page'), 'empty');
    assert.ok(stale.id('back'));
    assert.equal(stale.id('show'), undefined);
    assert.equal(stale.rows('mark').length + stale.rows('strip').length, 0);
    stale.controller.destroy();
  }
  assert.deepEqual(p.events, []);
  p.controller.destroy();
  restored.controller.destroy();
});
