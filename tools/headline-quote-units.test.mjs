/* global URL, console */
/** An article's headline is set from phrase units (.ja-unit, appendJaPieces); a quoted phrase was split across two
 * units, so 「成熟ノード」と could break inside (owed repair 7, 2026-11-10). A phrase in 「」 or 『』 now stays one unit
 * with the particle after its closing mark when the whole is at most 12 characters (jaQuotedRuns). The actual word rule
 * is lifted from the corridor and set in a silent page with every stylesheet the app loads, as the reader's title card
 * sets it: 26 px in a 347 px box. */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';
import { openCorridorSourcePage } from './corridor-source-page.mjs';

const read = (path) => readFileSync(new URL(path, CORRIDOR), 'utf8');
const stylesheets = [...read('index.html').matchAll(/<link rel="stylesheet" href="([^"]+)"/gu)].map(
  (match) => match[1],
);
const rule = corridorDeclarations(
  'corridor.js',
  [
    'JA_KANJI',
    'JA_KANA_RUN',
    'JA_COUNTER',
    'JA_OPENS_WORD',
    'JA_CLOSES',
    'jaSegmenter',
    'jaWords',
    'jaWordGroups',
    'JA_KANA_WORDS',
    'jaMendSegments',
    'jaGroupSegments',
    'jaEms',
    'jaQuotedRuns',
    'appendJaPieces',
  ],
  ['jaQuotedRuns'],
);
const articles = JSON.parse(read('data/articles/index.json')).articles;
const known = new Set(articles.map((row) => row.id));
const titles = [
  ...articles,
  ...JSON.parse(read('data/articles/library-candidates/index.json')).candidateRows.filter(
    (row) => row.libraryCandidate?.installable === false && !known.has(row.id),
  ),
].map((row) => row.title);

// Sets each title in the reader card's h1 and reads its lines (by the glyphs' own boxes) and its units' widths.
const setTitles = (list, size = 26, width = 347) => `(async () => {
  document.documentElement.dataset.room = 'reader';
  document.body.dataset.view = 'reader';
  document.body.innerHTML = '<div id="app"><main><div class="reader-card"><h1 class="view-title"></h1></div></main></div>';
  const h1 = document.querySelector('h1');
  h1.style.fontSize = '${size}px';
  h1.style.width = '${width}px';
  h1.style.boxSizing = 'content-box';
  h1.style.padding = '0';
  ${rule}
  const out = [];
  for (const title of ${JSON.stringify(list)}) {
    h1.replaceChildren();
    appendJaPieces(h1, jaWords(title));
    h1.classList.add('ja-flow');
    await document.fonts.ready;
    const rows = [];
    const walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      for (const [i, ch] of [...t.data].entries()) {
        const at = t.data.indexOf(ch, [...t.data].slice(0, i).join('').length);
        range.setStart(t, at);
        range.setEnd(t, at + ch.length);
        const box = range.getClientRects()[0];
        if (!box) continue;
        let row = rows.find((r) => Math.abs(r.top - box.top) < 8);
        if (!row) rows.push((row = { top: box.top, text: '' }));
        row.text += ch;
      }
    }
    rows.sort((a, b) => a.top - b.top);
    const units = [...h1.querySelectorAll('.ja-unit')].map((u) => ({ text: u.textContent, width: u.getBoundingClientRect().width,
      pieces: [...u.childNodes].map((n) => n.textContent) }));
    out.push({ title, lines: rows.map((r) => r.text), units, overflow: h1.scrollWidth > ${width} + 0.5 });
  }
  return out;
})()`;

let host;
beforeAll(async () => {
  host = await openCorridorSourcePage({ stylesheets, viewport: { width: 390, height: 844 } });
}, 60000);
afterAll(async () => {
  await host?.close();
});

test('the first Read article breaks 13 / 7 / 13 and 「成熟ノード」と is one unit of two lookup words', async () => {
  const [seen] = await host.page.evaluate(
    setTitles(['日本のお金でニューヨークに半導体工場――「成熟ノード」と「2ナノ」']),
  );
  expect(seen.lines).toEqual([
    '日本のお金でニューヨークに',
    '半導体工場――',
    '「成熟ノード」と「2ナノ」',
  ]);
  expect(seen.lines.map((line) => [...line].length)).toEqual([13, 7, 13]);
  const quote = seen.units.find((unit) => unit.text === '「成熟ノード」と');
  expect(quote).toBeTruthy();
  // its words stay their own text, so each keeps its own lookup door as before
  expect(quote.pieces).toEqual(['「成熟', 'ノード」と']);
});

test('no unit of any shelf title is wider than the 347 px box at 26 px, and no title overflows', async () => {
  expect(titles.length).toBeGreaterThan(250);
  const seen = await host.page.evaluate(setTitles(titles));
  const wide = seen.flatMap((row) =>
    row.units.filter((unit) => unit.width > 347).map((unit) => `${row.title}: ${unit.text}`),
  );
  expect(wide).toEqual([]);
  expect(seen.filter((row) => row.overflow).map((row) => row.title)).toEqual([]);
  // a quote longer than 12 characters keeps the word rule: it is never one unit
  for (const row of seen)
    for (const unit of row.units)
      if (/^[「『]/u.test(unit.text) && unit.pieces.length > 1)
        expect([...unit.text].length).toBeLessThanOrEqual(12);
}, 120000);

// John's Mac, a wide window (about 1728 px) with the 深 design on: the reader's headline is set at 36 px in about 640 px
test('at 36 px in 640 px the first title keeps both quotes whole and does not overflow', async () => {
  const [seen] = await host.page.evaluate(
    setTitles(['日本のお金でニューヨークに半導体工場――「成熟ノード」と「2ナノ」'], 36, 640),
  );
  console.log(`36 px in 640 px: ${seen.lines.join(' / ')}`);
  expect(seen.overflow).toBe(false);
  expect(seen.lines.some((line) => line.includes('「成熟ノード」と'))).toBe(true);
  expect(seen.lines.some((line) => line.includes('「2ナノ」'))).toBe(true);
});

// A word's card ends with one line of the word's own sentence. The card is seated beside its word in the same step it is
// made, so that line must have its final height at once: with a break allowed at each word's edge Chromium set it in five
// lines until the next frame, the card was measured about 80 px too tall, and the text under the tapped word moved that
// much too far (2026-12-27). The actual row and the actual el() are lifted and set with the app's own styles.
const row = corridorDeclarations('corridor.js', [
  'el',
  'JA_FLOW_SKIP',
  'jaFlowCache',
  'jaFlow',
  'jaNowrapQueue',
  'queueJaNowrap',
  'readerSentenceRow',
]);
const SENTENCE =
  '共和国の議会は、来年の春から全国の小学校と中学校で新しい時間割をためすことを、長い話し合いのあとで決めた。';

const setRow = (sentence) => `(async () => {
  document.documentElement.dataset.room = 'reader';
  document.body.dataset.view = 'reader';
  document.body.innerHTML = '<div id="mini"></div>';
  const card = document.getElementById('mini');
  Object.assign(card.style, { position: 'fixed', left: '16px', top: '100px', width: '358px', animation: 'none' });
  await document.fonts.ready;
  var jaRuleReady = true;
  const tx = (ja, en) => en, queueJaFit = () => {}, S = {}, sentencePracticeModule = null, miniAnchor = null;
  const teacherSentence = () => ({ quote: ${JSON.stringify(sentence)}, start: 0, end: 1, index: 0, p: { tokens: [{ s: ${JSON.stringify(sentence)} }] } });
  const readerTicketOrdinary = () => false, recordWritable = () => true, aiKey = () => '', sentenceKept = () => false;
  const saveOne = () => document.createElement('button'), readerSpeakEligible = () => false;
  ${rule}
  ${row}
  const height = () => card.querySelector('.mini-sentence-wrap').getBoundingClientRect().height;
  const frame = () => new Promise((done) => requestAnimationFrame(done));
  card.append(readerSentenceRow({}, 0));
  const first = height();
  for (let i = 0; i < 4; i += 1) await frame();
  const quote = card.querySelector('.mini-sentence-quote');
  return { first, settled: height(), text: quote.textContent, lang: quote.lang, white: getComputedStyle(quote).whiteSpace,
    cut: quote.scrollWidth > quote.clientWidth };
})()`;

test('the sentence line of a word card has its final height in the step that makes it', async () => {
  const seen = await host.page.evaluate(setRow(SENTENCE));
  expect(seen).toMatchObject({ text: SENTENCE, lang: 'ja', white: 'nowrap', cut: true });
  expect(seen.settled).toBeGreaterThan(40);
  expect(seen.first).toBe(seen.settled);
});

// A word's card that lacks only a few px of room beside its word: the text moves by just those and the card stands whole
// (its last row, "Study this sentence", stood under the cut for 2 to 6 px at 393 x 852; 2026-12-27). At most 24 px; more
// than that keeps the cut below the kanji rows, and nothing moves. The actual placeFloating seats a card of the app's own
// bands over a word in a scrolling page.
const seat =
  corridorDeclarations('corridor.js', [
    'rowCut',
    'MINI_FADE',
    'MINI_FADE_ROWS',
    'MINI_INK',
    'fadeCut',
    'placeFloating',
    'mustShowHeight',
  ]) + corridorDeclarations('modules/return.mjs', ['roomForCard']);
const ink = corridorDeclarations('modules/study-host.mjs', ['cardInk']);

/** Seats the card over a word that leaves it `short` px less than its whole height, the page `scrolled` px down. */
const seatCard = (short, scrolled = 600, gap = null) => `(async () => {
  document.documentElement.dataset.room = 'reader';
  document.body.dataset.view = 'reader';
  document.body.innerHTML = '<div id="app"></div><main id="reader" style="position:absolute;top:0;left:0;width:390px;height:4000px;max-width:none;overflow:visible"><span class="tok" style="position:absolute;left:150px;height:24px;width:48px">正月</span></main></div>'
    + '<nav id="primary-tabs" style="position:fixed;left:0;right:0;height:90px;bottom:auto"></nav>'
    + '<div id="mini" class="is-compact"><div class="mini-head"><div class="mini-head-text"><b class="mini-word">正月</b><span class="mini-gloss">New Year</span></div></div>'
    + '<div class="mini-actions"><button class="mini-take">Save</button></div>'
    + '<div class="mini-web"><div class="mini-band-head">KANJI</div><div class="mini-kanji"><button class="mini-kanji-row"><span class="mini-kanji-glyph">正</span></button><button class="mini-kanji-row"><span class="mini-kanji-glyph">月</span></button></div></div>'
    + '<div class="mini-sentence-wrap"><button class="mini-sentence-open" style="min-height:80px">Study this sentence</button></div></div>';
  Object.assign(document.documentElement.style, { scrollBehavior: 'auto', height: 'auto', overflow: 'auto' });
  Object.assign(document.body.style, { height: '4000px', overflow: 'visible' });
  await document.fonts.ready;
  const S = { view: 'reader', stack: [] }, ladderVisit = null, recordEpoch = 0;
  const frameFoot = () => ${gap === null ? 0 : 89}, layersMarkTop = () => null, markCardMore = () => {}, revealFloatingFocus = () => {};
  const slipScroller = () => 'window', pageCutAllowed = () => false, checkReaderGlide = () => {};
  ${ink}
  ${seat}
  const card = document.getElementById('mini'), word = document.querySelector('.tok');
  card.style.animation = 'none';
  const whole = card.getBoundingClientRect().height;
  scrollTo(0, ${scrolled});
  // the frame's edge is 8 px, the card stands 10 px over its word
  word.style.top = (8 + whole - ${short} + 10 - document.getElementById('reader').getBoundingClientRect().top) + 'px';
  // the tabs stand 150 px under the word: less room below it than above it, and far too little for the card
  document.getElementById('primary-tabs').style.top = word.getBoundingClientRect().bottom + 150 + 'px';
  if (${gap !== null}) {
    // This first line starts under the English and Text buttons. Moving it more than 213 px
    // would put their labels under the two fixed bars. Reserve the real card's measured ink.
    const head = document.createElement('div');
    head.className = 'reader-head';
    head.style.cssText = 'position:absolute;top:' + (${scrolled} + 302.64) + 'px;left:0;display:flex';
    head.innerHTML = '<button id="reader-english" style="height:52px">English</button><button id="dials-toggle" style="height:52px">Text</button>';
    document.body.append(head);
    word.style.top = (367.3 - document.getElementById('reader').getBoundingClientRect().top) + 'px';
    card.classList.add('is-cut');
    const room = mustShowHeight(card) - ${gap};
    card.classList.remove('is-cut');
    document.getElementById('primary-tabs').style.top = word.getBoundingClientRect().bottom + 10 + room - 213 + 8 + 'px';
  }
  const before = word.getBoundingClientRect();
  card._kept = { anchor: word };
  placeFloating(card, before);
  const box = card.getBoundingClientRect(), after = word.getBoundingClientRect(), last = card.querySelector('.mini-sentence-open').getBoundingClientRect();
  if (${gap !== null}) {
    const rows = [...card.querySelectorAll('.mini-kanji-row')];
    const controls = [...document.querySelectorAll('.reader-head > button')];
    const fade = card.classList.contains('is-cut') ? MINI_FADE : 0;
    return {
      held: controls.length === 2 && controls.every(n => n.getBoundingClientRect().top >= frameFoot()),
      readable: rows.length === 2 && rows.every(row => row.getBoundingClientRect().bottom <= box.bottom &&
        row.querySelector('.mini-kanji-glyph').getBoundingClientRect().bottom <= box.bottom - 1 - fade),
      separated: box.top >= after.bottom + 9.9 && box.bottom <= document.getElementById('primary-tabs').getBoundingClientRect().top - 7.9,
    };
  }
  return { room: Math.round((before.top - 18 - whole) * 10) / 10, moved: after.top - before.top, glide: card.dataset.glide ?? null,
    cut: card.classList.contains('is-cut'), rowShown: last.bottom <= box.bottom + 0.5 && last.height > 20, clear: box.bottom <= after.top || box.top >= after.bottom };
})()`;

test('a card short of a few px of room stands whole: the text moves by those, 24 px at the most', async () => {
  for (const short of [2, 6, 24]) {
    const seen = await host.page.evaluate(seatCard(short));
    expect(seen).toMatchObject({ room: -short, cut: false, rowShown: true, clear: true });
    expect(seen.moved).toBeGreaterThanOrEqual(short);
    expect(seen.moved).toBeLessThan(short + 1.01);
    expect(Number(seen.glide)).toBe(-seen.moved);
  }
});

test('with room for the whole card, more than 24 px short, or no way to scroll, the text stands still', async () => {
  expect(await host.page.evaluate(seatCard(0))).toMatchObject({
    moved: 0,
    glide: null,
    cut: false,
    rowShown: true,
  });
  expect(await host.page.evaluate(seatCard(26))).toMatchObject({
    moved: 0,
    glide: null,
    cut: true,
    rowShown: false,
    clear: true,
  });
  // the page's own top: the text can't come down, so the card is cut as before
  expect(await host.page.evaluate(seatCard(6, 0))).toMatchObject({
    moved: 0,
    glide: null,
    cut: true,
    rowShown: false,
    clear: true,
  });
});

test('a first-line popup preserves both header controls when all kanji clear the fade', async () => {
  // Four pixels of the reserved fade can use blank row padding. Twenty would cover the last glyph.
  expect(await host.page.evaluate(seatCard(0, 220, 4))).toEqual({
    held: true,
    readable: true,
    separated: true,
  });
  expect(await host.page.evaluate(seatCard(0, 220, 20))).toEqual({
    held: false,
    readable: true,
    separated: true,
  });
});
