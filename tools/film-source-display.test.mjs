import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { URL } from 'node:url';
import { test } from 'vitest';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';
import * as positions from '../prototypes/corridor/reading-position.mjs';
import {
  prepareReadingLight,
  verifyLightAnchor,
} from '../prototypes/corridor/modules/reading-light.mjs';
import { pageLightHost } from '../prototypes/corridor/modules/room-host.mjs';
import { createPageLightRoom } from '../prototypes/corridor/modules/rooms/page-light/index.mjs';
import { readingTitle } from '../prototypes/corridor/modules/reader-english.mjs';
const read = (name) => JSON.parse(readFileSync(new URL('data/articles/' + name, CORRIDOR), 'utf8'));
const source = () =>
  vm.runInNewContext(
    corridorDeclarations('modules/library.mjs', ['catalogFilmDisplay']) + ';catalogFilmDisplay',
  );
test('The source references in the twelve film essays are Japanese in the reader and on its shelf, without moving saved positions', () => {
  const clean = source();
  let count = 0,
    refs = 0,
    clips = 0;
  for (const card of read('index.json').articles.filter((p) => /^bunki-essay-n[12]-/u.test(p.id))) {
    const raw = read(card.file);
    const text = raw.tokens.map((t) => t.s).join('');
    const n = text.match(/V[1-5]/gu)?.length || 0;
    const frozen = JSON.stringify(raw);
    const result = clean(raw);
    assert.equal(JSON.stringify(raw), frozen, 'do not edit the original');
    assert.equal(result.id, raw.id);
    assert.deepEqual(result.paras, raw.paras);
    assert.equal(result.tokens.length, raw.tokens.length);
    if (!n) {
      assert.equal(result, raw);
      continue;
    }
    count++;
    refs += n;
    const line = result.tokens.map((t) => t.s).join('');
    const expected = text
      .replace(/（V[1-5]）/gu, '')
      .replace(/動画V5/gu, '動画')
      .replace(/のV5/gu, 'の動画')
      .replace(/V[1-5]/gu, 'この映像');
    assert.equal(line, expected);
    assert.doesNotMatch(result.text, /V[1-5]/u);
    for (const [i, t] of raw.tokens.entries()) {
      const after = result.tokens[i];
      if (after.s === t.s) {
        assert.deepEqual(after, t);
        continue;
      }
      assert(['V', '1', '2', '3', '4', '5', '（', '）'].includes(t.s));
      assert.equal(after.c, false);
      assert.equal(after.f.map((p) => p.t).join(''), after.s);
      if (after.s === '映像') assert.equal(after.r, 'えいぞう');
      if (after.s === '動画') assert.equal(after.r, 'どうが');
    }
    if (/V[1-5]/u.test(card.snippet)) {
      clips++;
      assert.equal(clean(card).snippet, card.snippet.replace(/（V[1-5]）/gu, ''));
    }
  }
  assert.deepEqual([count, refs, clips], [12, 17, 2]);
});
test('Keep genuine text and source IDs elsewhere. Wire the shelf and bodies to one scoped adapter.', () => {
  const clean = source();
  const p = {
    id: 'bunki-essay-n1-other',
    source: 'other',
    snippet: 'V4',
    text: '動画（V4）',
    tokens: [{ s: 'V' }, { s: '4' }],
  };
  assert.equal(clean(p), p);
  const game = { ...p, id: 'score', source: 'bunki-original-reading-catalog' };
  assert.equal(clean(game), game);
  const longer = {
    ...game,
    id: 'bunki-essay-n1-sports',
    text: 'V14',
    snippet: 'V14',
    tokens: [{ s: 'V' }, { s: '14' }],
  };
  assert.equal(clean(longer), longer);
  const src = readFileSync(new URL('corridor.js', CORRIDOR), 'utf8');
  assert.match(
    src.slice(
      src.indexOf('installLibraryVisibility(articleIndex);'),
      src.indexOf('await installLibraryCandidates();'),
    ),
    /catalogFilmDisplay/u,
  );
  assert.match(corridorDeclarations('corridor.js', ['ensureArticle']), /catalogFilmDisplay/u);
  assert.match(corridorDeclarations('corridor.js', ['ensureArticle']), /file: p\.file/u);
  const film = vm.runInNewContext(
    corridorDeclarations('modules/library.mjs', ['jinguFilm']) + ';jinguFilm',
  );
  assert.match(film('bunki-essay-n2-feel-jingu-musubi').en, /Musuhi Digest/u);
});

test('A hidden film reference keeps both sides of the same sentence and their original positions', () => {
  const file = 'bunki-essay-n1-ise-time.json';
  const p = source()(read(file));
  p.english = read('en/' + file).rows;
  const api = vm.runInNewContext(
    [
      corridorDeclarations('corridor.js', ['articleEnglish', 'ownSentenceExample']),
      corridorDeclarations('modules/dictionary.mjs', ['findExamples', 'wordStandsAt']),
      corridorDeclarations('modules/word-entry.mjs', ['takenContext']),
      corridorDeclarations('modules/worlds.mjs', ['wwSentences']),
      '({ ownSentenceExample, findExamples, takenContext, wwSentences })',
    ].join('\n'),
    { D: { passages: [p] }, learnerSourceLabel: (article) => article.title },
  );
  const expected = '伊勢神宮の公式映像「産霊ダイジェスト」は、神宮の時間を年表として示さない。';
  const [start, end, english] = p.english.find(([at]) => at === 27);
  assert.equal(end, 53);
  assert.equal(
    p.tokens.slice(32, 36).every((token) => token.s === ''),
    true,
  );

  for (const [index, word] of [
    [31, '映像'],
    [44, '時間'],
  ]) {
    const target = p.tokens[index];
    assert.equal(target.s, word);
    const matches = (token) => token === target;
    const node = { t: 'word', id: word, from: { passage: p.id, index } };
    const own = api.ownSentenceExample(node);
    const [example] = api.findExamples(word, 1, null, matches);
    const saved = api.takenContext({ ctx: { p: p.id, i: index, scope: 'sent' } }, matches);
    const world = [];
    api.wwSentences(p, matches, 1, world);
    for (const row of [own, example, saved, world[0]]) {
      assert.equal(row.start, start);
      assert.equal(row.tokens.length, end - start);
      assert.equal(row.tokens.map((token) => token.s).join(''), expected);
      assert.equal(row.tokens[index - start], target);
    }
    assert.equal(own.en, english);
    assert.equal(example.en, english);
    assert.equal(saved.targetOffset, index - start);
  }
});

const filmReader = [
  corridorDeclarations('corridor.js', [
    'ensureArticle',
    'renderedReadingPlaces',
    'passage',
    'readerPlaceQuote',
    'updateReaderPlaceSave',
    'updateReadingPlaces',
    'renderReadingPlaces',
  ]),
  corridorDeclarations('modules/library.mjs', ['catalogFilmDisplay', 'resolveReadingPlace']),
  '({ ensureArticle, readerPlaceQuote, renderedReadingPlaces, renderReadingPlaces, renderPageLight, resolveReadingPlace, updateReadingPlaces, updateReaderPlaceSave })',
].join('\n');

function readerFixture() {
  const id = 'bunki-essay-n1-ise-time';
  const D = { passages: read('index.json').articles, archive: true };
  const row = D.passages.find((p) => p.id === id);
  const noop = () => {};
  const context = {
    D,
    bundledArticle: (p) => read(p.file),
    markTeFormAuxiliaries: noop,
    markSenseContext: noop,
    ensureSenseSidecar: noop,
    settleShownFrontVoice: noop,
    ensureReadingPositionModule: async () => positions,
    tx: (_ja, en) => en,
    // the joined reader names places by the edition heading and keeps a learning-source visit out of Page Light
    readingTitle,
    learningSourceVisit: null,
  };
  context.renderPageLight = createPageLightRoom(
    pageLightHost(() => context),
    context,
  ).renderPageLight;
  return {
    id,
    row,
    original: read(row.file),
    context,
    api: vm.runInNewContext(filmReader, context),
  };
}

test('An old bookmark locates its visible word on either side of a film label and on a later repeat', async () => {
  const { row, api, original } = readerFixture();
  for (const index of [31, 44, 897]) {
    const anchor = await positions.createBundledReadingAnchor(original, index);
    const resolved = await api.resolveReadingPlace(anchor);
    assert.ok(resolved, 'old place must reopen on token ' + index);
    assert.equal(resolved.p, row);
    assert.equal(resolved.index, index);
    const prefix = original.text
      .slice(0, anchor.position.start)
      .replace('（V4）', '')
      .replace('V4', 'この映像');
    assert.equal(resolved.start, prefix.length);
    assert.equal(row.text.slice(resolved.start, resolved.end), original.tokens[index].s);
    assert.doesNotMatch(row.text, /V[1-5]/u);
  }
  for (const [i, token] of original.tokens.entries()) {
    if (token.s !== row.tokens[i].s)
      assert.equal(
        await api.resolveReadingPlace(await positions.createBundledReadingAnchor(original, i)),
        null,
      );
  }
  const old = await positions.createBundledReadingAnchor(original, 44);
  assert.equal(
    await api.resolveReadingPlace({ ...old, source: { ...old.source, sha256: '0'.repeat(64) } }),
    null,
  );
  row.text += '。';
  assert.equal(await api.resolveReadingPlace(old), null);
});

test('A repeated phrase is distinguished even in identical sentences and a unique word stays compact', () => {
  const { api } = readerFixture();
  const tokens = ['本', '。', '本', '。', '本', 'を', '読む', '。'].map((s) =>
    Object.freeze({ s, b: s, p: s === 'を' ? '助詞' : '名詞' }),
  );
  Object.freeze(tokens);
  assert.equal(api.readerPlaceQuote(tokens, 0), '1/3 · 本');
  assert.equal(api.readerPlaceQuote(tokens, 2), '2/3 · 本');
  assert.equal(api.readerPlaceQuote(tokens, 4), '本を読む');
  assert.equal(api.readerPlaceQuote(tokens, 6), '');
  assert.equal(api.readerPlaceQuote(tokens, -1), '');
  assert.equal(api.readerPlaceQuote(undefined, 0), '');
});

test('A bookmark phrase stops on both sides of the chapter heading in ごん狐', () => {
  const { api } = readerFixture();
  const { tokens, paras } = read('aozora-000628.json');
  assert.equal(paras[0], 1);
  assert.match(api.readerPlaceQuote(tokens, 0, paras), /一$/u);
  assert.equal(api.readerPlaceQuote(tokens, 1, paras), 'これは');
  assert.equal(api.readerPlaceQuote(tokens, 2067, paras), 'これはしまった');
});

test('A new bookmark writes exactly the original source digest and span and refuses replaced slots', async () => {
  const { id, row, original, api, context } = readerFixture();
  await api.ensureArticle(row);
  let index = null,
    writable = true;
  const nodes = [];
  const saves = [],
    failures = [];
  const app = {
    saveReadingPosition: async ({ anchor }) => {
      saves.push(anchor);
      return { status: 'active' };
    },
  };
  const el = () => {
    const node = {
      dataset: {},
      isConnected: true,
      children: [],
      append(...nodes) {
        this.children.push(...nodes);
      },
      setAttribute(k, v) {
        this[k] = String(v);
      },
      getAttribute(k) {
        return this[k];
      },
      querySelector: () => ({}),
      addEventListener(_, fn) {
        this.click = fn;
      },
    };
    nodes.push(node);
    return node;
  };
  const getElementById = (id) => nodes.find((n) => n.id === id);
  Object.assign(context, {
    S: { view: 'reader', passageId: id },
    el,
    biLabel: el,
    recordWritable: () => writable,
    recordApp: app,
    currentRecordNoteView: () => ({ app, epoch: 1, readingViews: [] }),
    document: { getElementById },
    canonicalRecordJson: JSON.stringify,
    readerTakeCurrent: () => (index === null ? null : { id: row.tokens[index].b, p: id, index }),
    crypto: globalThis.crypto,
    readingExpected: () => ({}),
    readingPlaceFailure(note, error) {
      failures.push(error);
      note.textContent = 'Refused';
    },
    refreshCommittedRecordNotes() {},
  });
  let dock;
  const container = api.renderReadingPlaces(row, {
    before(node) {
      dock = node;
    },
  });
  const button = getElementById('reader-place-save'),
    note = getElementById('reader-place-note');
  const here = getElementById('reader-place-here');
  // the button says itself what is missing, and then what it keeps: no sentence stands under it
  api.updateReaderPlaceSave();
  assert.equal(button.textContent, 'Touch a word to bookmark it');
  assert.equal(button.disabled, true);
  assert.equal(note.textContent, '');
  assert.equal(here.hidden, true);
  index = 44;
  api.updateReaderPlaceSave();
  assert.equal(button.textContent, 'Bookmark at 時間');
  assert.equal(button.disabled, false);
  assert.equal(note.textContent, '');
  assert.equal(here?.textContent, 'Bookmark at 時間');
  assert.equal(here.dataset.quote, '神宮の時間');
  assert.equal(here.getAttribute('aria-label'), 'Bookmark at 時間 · 神宮の時間');
  assert.ok(dock.children.includes(here));
  assert.ok(!container.children.includes(here));
  const saving = here.click();
  await button.click();
  await here.click();
  await saving;
  assert.equal(here.textContent, 'Bookmarked at 時間');
  assert.equal(here.getAttribute('aria-disabled'), 'true');
  await here.click();
  assert.deepEqual(failures, []);
  assert.deepEqual(saves, [await positions.createBundledReadingAnchor(original, index)]);
  api.updateReadingPlaces(container);
  assert.match(note.textContent, /時間 is saved/u);
  assert.equal(button.disabled, false);
  api.renderedReadingPlaces.delete(container); // force the same-view refresh to repaint
  api.updateReadingPlaces(container);
  await here.click();
  assert.equal(saves.length, 1);
  assert.equal(here.textContent, 'Bookmarked at 時間');
  assert.equal(here.getAttribute('aria-label'), 'Bookmarked at 時間 · 神宮の時間');
  for (const [position, quote] of [
    [160, '速さの時間'],
    [620, '待つ時間'],
    [631, '滞在する時間'],
  ]) {
    index = position;
    api.updateReaderPlaceSave();
    assert.equal(here.dataset.quote, quote);
    assert.equal(here.getAttribute('aria-label'), 'Bookmark at 時間 · ' + quote);
  }
  assert.equal(here.textContent, 'Bookmark at 時間');
  assert.equal(here.getAttribute('aria-disabled'), 'false');
  index = original.tokens.findIndex((t, i) => t.s === 'V' && row.tokens[i].s === 'この');
  assert.ok(index >= 0);
  api.updateReaderPlaceSave();
  await here.click();
  assert.equal(saves.length, 1);
  assert.equal(failures[0]?.code, 'source-unavailable');
  api.updateReadingPlaces(container);
  assert.equal(note.textContent, 'Refused');
  assert.equal(here.textContent, `Retry at ${row.tokens[index].b}`);
  index = 31;
  api.updateReaderPlaceSave();
  assert.equal(note.textContent, '');
  assert.equal(button.textContent, 'Bookmark at 映像');
  assert.equal(here.textContent, 'Bookmark at 映像');
  const pending = button.click();
  index = 44;
  api.updateReaderPlaceSave();
  await pending;
  assert.equal(button.textContent, 'Bookmark at 時間');
  assert.equal(note.textContent, '');
  assert.equal(saves.length, 1);
  writable = false;
  api.updateReadingPlaces(container);
  assert.equal(button.disabled, true);
  assert.equal(here.hidden, true);
  assert.equal(here.dataset.quote, undefined);
});

test('Passage comparison keeps the verified anchor while highlighting and checking audio on clean text', async () => {
  const { id, api, context, row } = readerFixture();
  const heard = [];
  const source = { passage: id, index: 44, word: '時間', reading: 'じかん' };
  const ready = Promise.withResolvers(),
    played = Promise.withResolvers();
  const el = () => ({
    dataset: {},
    isConnected: true,
    append() {},
    addEventListener() {},
    replaceChildren() {},
    focus() {
      ready.reject(new Error('comparison could not mount'));
    },
  });
  Object.assign(context, {
    S: { view: 'page-light', navigationReturns: [{ pageLight: { intent: 'compare', source } }] },
    personalHost: false,
    recordReady: () => true,
    bi: () => true,
    el,
    voiceLayer: {
      canSayExcerpt({ text }) {
        heard.push(text);
        return false;
      },
    },
    articleNarration: null,
    playNarratedExcerpt: played.resolve,
    fetch: async () => ({
      ok: true,
      json: () => JSON.parse(readFileSync(new URL('data/encounter-index.json', CORRIDOR), 'utf8')),
    }),
  });
  api.renderPageLight(el(), async () => ({
    prepareReadingLight,
    verifyLightAnchor,
    projectEncounterEvidence: () => [],
    mountPageLight(_host, options) {
      ready.resolve(options);
    },
  }));
  const options = await ready.promise;
  assert.ok(options.leaves.length > 0);
  const { origin } = options.leaves[0];
  assert.equal(origin.index, source.index);
  assert.match(origin.quote, /V4/u);
  const display = options.displayAnchor(origin);
  assert.equal(display.quote, origin.quote.replace('（V4）', ''));
  assert.equal(display.quote.slice(display.offset, display.offset + 2), '時間');
  assert.equal(options.canListen(origin), false);
  assert.deepEqual(heard, [display.quote]);
  assert.match(origin.quote, /V4/u);
  assert.doesNotMatch(row.text, /V4/u);
  context.voiceLayer.canSayExcerpt = () => true;
  options.listen(origin, { isConnected: true });
  assert.equal(await played.promise, display.quote);
});

test('A bookmark points at the second 時間 in one excerpt without changing the saved text', async () => {
  const { row, api, context, original } = readerFixture();
  const anchor = await positions.createBundledReadingAnchor(original, 631);
  const view = {
    sourceId: anchor.source.sourceId,
    projection: { tombstones: [] },
    headResumes: [{ operationRefs: [{ opId: 'test' }], payload: { anchor } }],
  };
  const ready = Promise.withResolvers();
  let quote;
  const el = (tag, cls, text) => {
    const node = {
      dataset: {},
      tag,
      textContent: text,
      isConnected: true,
      append() {},
      addEventListener() {},
      setAttribute() {},
      querySelector: () => ({ append() {} }),
      replaceChildren(...parts) {
        this.parts = parts;
      },
      set disabled(value) {
        if (!value && this.dataset.readingReturn) ready.resolve();
      },
    };
    if (cls === 'reading-place-quote') quote = node;
    return node;
  };
  Object.assign(context, {
    el,
    biLabel: el,
    document: { getElementById: () => null },
    canonicalRecordJson: JSON.stringify,
    recordWritable: () => true,
    currentRecordNoteView: () => ({ readingViews: [view] }),
    readingPlaceFailure: (_status, error) => ready.reject(error),
  });
  api.renderReadingPlaces();
  await ready.promise;
  assert.ok(quote.parts, 'the exact occurrence must be marked');
  const [before, mark, after] = quote.parts;
  assert.equal(mark.tag, 'mark');
  assert.equal(mark.textContent, '時間');
  assert.equal(before.indexOf('時間'), 3);
  assert.equal(before.length, 19);
  const found = await api.resolveReadingPlace(anchor);
  assert.equal(found.index, 631);
  assert.equal(
    before + mark.textContent + after,
    '…' + row.text.slice(found.start - 18, found.start + 64),
  );
});
