import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { fakeDocument } from '../../tools/support/fake-dom.mjs';

function extract(name, start, end) {
  const s = readFileSync('prototypes/corridor/modules/' + name + '.mjs', 'utf8');
  const a = s.indexOf(start),
    b = s.indexOf(end, a + 1);
  assert.ok(a >= 0 && b > a);
  return s.slice(a, b).replace('export function bindListenRow', 'function bindListenRow');
}

function model() {
  const p = { id: 'a' },
    owner = {},
    writes = [];
  let swaps = 0,
    focuses = 0,
    next;
  function node(parentElement, attrs = {}, text = '') {
    const data = new Map(Object.entries(attrs)),
      styles = new Map();
    return {
      parentElement,
      getAttribute: (k) => data.get(k) ?? null,
      setAttribute(k, v) {
        data.set(k, v);
        writes.push(k);
      },
      removeAttribute(k) {
        data.delete(k);
        writes.push(k);
      },
      style: {
        getPropertyValue: (k) => styles.get(k),
        setProperty(k, v) {
          styles.set(k, v);
          writes.push(k);
        },
      },
      get textContent() {
        return text;
      },
      set textContent(v) {
        text = v;
        writes.push('text');
      },
      childNodes: ['icon'],
      replaceChildren(...items) {
        this.childNodes = items;
        writes.push('icon');
      },
    };
  }
  const api = runInNewContext(
    extract('voice', 'const liveListenRows', 'function placeListenRow(') +
      '\n({bindListenRow,refreshListenRow})',
    {
      document: {
        querySelector: () => a.row,
        get activeElement() {
          return a.listen;
        },
        getElementById: () => ({
          focus() {
            focuses++;
          },
        }),
      },
      passage: () => p,
      buildListenRow: () => next.row,
      placeListenRow: () => {
        swaps++;
      },
    },
  );
  const make = (playing, source = p, reader = owner, open = 'true', label = 'Close') => {
    const row = Object.assign(
      node(
        null,
        playing
          ? { 'data-voice-state': 'playing' }
          : { 'data-voice-state': 'paused', 'data-voice-silent': 'network' },
      ),
      { contains: () => true, dataset: { passage: source.id, open } },
    );
    const binding = {
      p: source,
      owner: reader,
      mark: node(row, { 'aria-label': label }),
      listen: Object.assign(
        node(row, { 'aria-pressed': String(playing), 'aria-label': playing ? 'Pause' : 'Resume' }),
        { id: 'listen-toggle' },
      ),
      track: node(row, { 'aria-valuenow': playing ? '50' : '0' }),
      listenNote: node(row, playing ? {} : { title: 'Offline' }, playing ? 'Reading' : 'Paused'),
      rate: node(row, { 'aria-label': playing ? 'One' : 'Slow' }, playing ? '1×' : '0.75×'),
    };
    binding.listen.childNodes = [playing ? 'pause' : 'play'];
    binding.track.style.setProperty('--played', playing ? '.5' : '0');
    api.bindListenRow(row, binding);
    return { row, ...binding };
  };
  const a = make(false);
  return {
    a,
    p,
    owner,
    make,
    writes,
    change(to) {
      next = to;
      writes.length = 0;
      api.refreshListenRow();
      return [swaps, focuses];
    },
  };
}
test('pause and play keep focused controls and update every live field without repeating mutations', () => {
  const { a, make, change, writes } = model();
  assert.deepEqual(change(make(true)), [0, 0]);
  assert.equal(a.listen.getAttribute('aria-label'), 'Pause');
  assert.equal(a.listen.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(a.listen.childNodes, ['pause']);
  assert.equal(a.row.getAttribute('data-voice-state'), 'playing');
  assert.equal(a.row.getAttribute('data-voice-silent'), null);
  assert.equal(a.listenNote.getAttribute('title'), null);
  assert.equal(a.listenNote.textContent, 'Reading');
  assert.equal(a.track.style.getPropertyValue('--played'), '.5');
  assert.equal(a.track.getAttribute('aria-valuenow'), '50');
  assert.equal(a.rate.getAttribute('aria-label'), 'One');
  assert.equal(a.rate.textContent, '1×');
  assert.deepEqual(change(make(true)), [0, 0]);
  assert.deepEqual(writes, []);
  assert.deepEqual(change(make(false)), [0, 0]);
  assert.equal(a.listenNote.getAttribute('title'), 'Offline');
  assert.equal(a.row.getAttribute('data-voice-silent'), 'network');
  assert.deepEqual(a.listen.childNodes, ['play']);
});
test('new bindings, language, placement, removed controls and legacy rows still replace and restore', () => {
  for (const mode of ['reused id', 'engine', 'language', 'placement', 'lost', 'legacy']) {
    const { a, p, owner, make, change } = model();
    const next = make(
      true,
      mode === 'reused id' ? { ...p } : p,
      mode === 'engine' ? {} : owner,
      mode === 'placement' ? 'false' : 'true',
      mode === 'language' ? '閉じる' : 'Close',
    );
    if (mode === 'lost') a.listen.parentElement = null;
    if (mode === 'legacy') next.row = { ...next.row };
    assert.deepEqual(change(next), [1, 1], mode);
  }
});
test('resume follows an existing band once after playback, never after a superseding action', () => {
  for (const mode of [
    'follow',
    'cover',
    'reading',
    'gloss',
    'hidden',
    'detach',
    'paused',
    'next',
    'replaced',
    'other',
    'redrawn',
  ]) {
    let measures = 0,
      scrolled = 0,
      repaints = 0,
      callback;
    const first = {
      isConnected: true,
      hasAttribute: () => mode !== 'redrawn',
      getBoundingClientRect() {
        measures++;
        return { top: 0, bottom: 5 };
      },
      scrollIntoView() {
        scrolled++;
      },
    };
    const reader = {
        pid: 'a',
        session: { index: 0, state: 'playing' },
        lit: 0,
        sentences: [{ els: [first] }],
      },
      { doc, html } = fakeDocument(),
      token = html('span', { class: 'tok' });
    doc.body.append(html('main', { id: 'reader' }, token));
    let current = 'a';
    const show = runInNewContext(
      extract('voice-layer', '  function followSentence(first)', "  /** The article's sentences") +
        '\nshowSentence',
      {
        reader,
        doc,
        coverOpen: () => mode === 'cover',
        litWords: () => [first],
        highlighting: () => true,
        paintLit() {
          repaints++;
        },
        clearSpeaking: () => {},
        view: {
          innerHeight: 500,
          requestAnimationFrame(f) {
            callback = f;
          },
        },
        host: { passage: () => ({ id: current }) },
      },
    );
    show(0, true);
    if (mode === 'redrawn') {
      assert.equal(repaints, 1);
      assert.equal(scrolled, 1);
      continue;
    }
    assert.equal(repaints + measures + scrolled, 0);
    if (mode === 'hidden') doc.hidden = true;
    if (mode === 'detach') first.isConnected = false;
    if (mode === 'paused') reader.session.state = 'paused';
    if (mode === 'next') reader.session.index++;
    if (mode === 'replaced') reader.session = { ...reader.session };
    if (mode === 'other') current = 'b';
    // A lookup can start between the resume press and the queued frame.
    if (mode === 'reading' || mode === 'gloss') token.dataset.ladderRung = mode;
    callback();
    assert.equal(measures, mode === 'follow' ? 1 : 0, mode);
    assert.equal(scrolled, measures);
    if (token.dataset.ladderRung) {
      delete token.dataset.ladderRung;
      show(0, true);
      callback();
      assert.equal(measures, 1, mode);
      assert.equal(scrolled, 1, mode);
    }
  }
});
