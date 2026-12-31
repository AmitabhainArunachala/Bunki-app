import { expect, it } from 'vitest';
import { voicePage } from './support/voice-layer-page.mjs';

async function reading() {
  const p = { id: 'lookup', tokens: [{ s: '一文目です。' }, { s: '二文目です。' }], paras: [] };
  const page = await voicePage({ passage: () => p });
  const { api, html } = page;
  page.view = 'reader';
  const main = html(
    'main',
    { id: 'reader' },
    html(
      'p',
      { class: 'reader-prose' },
      ...p.tokens.map(({ s }, i) => html('span', { class: 'tok', 'data-index': String(i) }, s)),
    ),
  );
  let follows = 0;
  for (const token of main.querySelectorAll('.tok')) {
    token.getBoundingClientRect = () => ({ top: 0, bottom: 22 });
    token.scrollIntoView = () => {
      follows++;
    };
  }
  page.show(main);
  api.reader.toggle(p);
  const first = page.now().session;
  first.index = 1;
  first.request.onSentence(1);
  expect(follows).toBe(1);
  const sheet = html(
    'div',
    { id: 'sheet', 'data-node': 'word:森' },
    html('h2', { class: 'headword' }, '森'),
    html('div', { class: 'example' }, html('p', { class: 'example-ja' }, '森を歩く。')),
  );
  const mini = html(
    'div',
    { id: 'mini' },
    html(
      'div',
      { id: 'mini-sentence-pane' },
      html('p', { class: 'mini-sentence-full' }, '例文です。'),
    ),
  );
  mini.getClientRects = () => [{ width: 10, height: 10 }];
  function lookup(node) {
    if (node === sheet) main.setAttribute('inert', '');
    page.body.append(node);
    api.mount(page.doc);
    page.settle();
  }
  const state = () => api.reader.state(p);
  function resumed() {
    expect(page.now()?.voiceKey).toBe('article:lookup');
    expect(page.now().session.request.from).toBe(1);
    page.now().session.request.onSentence(1);
    expect(follows).toBe(page.doc.getElementById('mini') || sheet.isConnected ? 1 : 2);
    expect(state()).toMatchObject({ playing: true, index: 1 });
    expect(page.reads.filter((r) => !r.session.ended)).toHaveLength(1);
  }
  return { page, api, p, first, mini, sheet, lookup, state, resumed };
}

it('continues from the same sentence after the mini sentence ends or is dismissed', async () => {
  for (const dismiss of [false, true]) {
    const { page, api, mini, lookup, resumed } = await reading();
    lookup(mini);
    page.mark('box-sentence').click();
    expect(page.now().texts).toEqual(['例文です。']);
    if (dismiss) {
      mini.remove();
      api.stop({ keepReader: true });
    } else page.finish();
    resumed();
    expect(page.reads).toHaveLength(3);
  }
});

it('only the last lookup turn may release the article, even after a late word callback', async () => {
  const { page, sheet, lookup, resumed } = await reading();
  lookup(sheet);
  page.mark('entry-headword').click();
  const word = page.now().session;
  expect(page.now().texts).toEqual(['森']);
  page.mark('example').click();
  expect(word.ended).toBe(true);
  word.request.onState('done');
  expect(page.now().texts).toEqual(['森を歩く。']);
  expect(page.reads).toHaveLength(3);
  page.finish();
  resumed();
  word.request.onState('error', 'voice-timeout');
  expect(page.reads).toHaveLength(4);
});

it('keeps a learner pause before, during or after a lookup until Play', async () => {
  for (const when of ['before', 'during', 'after']) {
    const { page, sheet, lookup, p, api, state, first } = await reading();
    lookup(sheet);
    // Supply pause to the seam double, leaving ownership and the reader controls in the layer.
    const pause = () => {
      const live = page.now()?.session;
      if (live)
        live.pause = () => {
          live.state = 'paused';
          live.request.onState('paused');
        };
      api.reader.toggle(p);
    };
    if (when === 'before') pause();
    page.mark('entry-headword').click();
    expect(first.ended).toBe(true);
    if (when === 'during') pause();
    page.finish();
    if (when === 'after') pause();
    expect(state()).toMatchObject({ playing: false, paused: true, index: 1 });
    if (when !== 'after') {
      expect(page.now()).toBeNull();
      api.reader.toggle(p);
      expect(page.now().session.request.from).toBe(1);
    }
  }
});

it('continues after unavailable lookup audio and retires both turns on departure', async () => {
  for (const leave of [false, true]) {
    const { page, api, lookup, sheet, resumed } = await reading();
    lookup(sheet);
    page.mark('entry-headword').click();
    const word = page.now().session;
    const deliver = word.request.onState;
    if (leave) {
      page.view = 'shelf';
      api.stop({ keepReader: false, screenChanged: true, keepBody: true });
      deliver('done');
      expect(page.now()).toBeNull();
      expect(page.reads).toHaveLength(2);
    } else {
      // Release the seam before delivering the error, just as the real queue does.
      word.request.onState = () => deliver('error', 'voice-timeout');
      page.finish();
      resumed();
      expect(page.mark('entry-headword').classList.contains('is-speaking')).toBe(false);
    }
  }
});

it('keeps the original article session for silent dismissal and an automatic request', async () => {
  const { page, api, first, lookup, mini } = await reading();
  lookup(mini);
  api.sayWord({ word: '森', text: 'もり', button: page.mark('box-sentence'), automatic: true });
  mini.remove();
  api.stop({ keepReader: true });
  expect(page.now().session).toBe(first);
  expect(page.reads).toHaveLength(1);
});

it('keeps an unfinished press and never wakes a paused article for an automatic request', async () => {
  const { page, api, p, sheet, lookup, state } = await reading();
  lookup(sheet);
  const speaker = page.mark('entry-headword');
  speaker.click();
  const pending = page.now().session;
  pending.state = 'loading';
  pending.request.onState('loading');
  speaker.click();
  expect(page.now()?.session === pending).toBe(true);
  expect(page.reads).toHaveLength(2);
  api.reader.toggle(p);
  api.sayWord({ word: '森', text: 'もり', button: speaker, automatic: true });
  expect(page.now()?.session === pending).toBe(true);
  page.finish();
  expect(state()).toMatchObject({ playing: false, paused: true, index: 1 });
  expect(page.reads).toHaveLength(2);
});
