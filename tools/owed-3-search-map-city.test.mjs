/* global URL */
/** Three repairs (owed-3, 2026-11-10), each run from the corridor's actual code.
 * 1 · After the Kodansha map opened from a kanji page, Words stayed on the Kodansha lens and a typed word found nothing.
 *     A query typed into the search field now leaves a finder lens for Words; a number typed under the Kodansha lens
 *     stays a Kodansha number (typedSearchLens, wired into the search field's input).
 * 2 · The map's top row of glyphs was cut under the map's head: its seek now lands on a whole row (renderKkldMap).
 * 3 · Today's city ran through the lines under the day's word and its "Kanji with 貝 →" link. Since 2026-12-17 the
 *     picture of the day's reading stands there instead, and the same holds for it: it never runs behind the word. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';
import { openCorridorSourcePage } from './corridor-source-page.mjs';
import { food, life, room } from '../prototypes/corridor/tools/lookup-fixture.mjs';

const index = readFileSync(new URL('index.html', CORRIDOR), 'utf8');
const stylesheets = [...index.matchAll(/<link rel="stylesheet" href="([^"]+)"/gu)].map(
  (match) => match[1],
);

describe('1 · a word typed after the Kodansha map is a word search', () => {
  const lens = () =>
    vm.runInNewContext(
      `${corridorDeclarations('corridor.js', ['typedSearchLens'])}; typedSearchLens`,
    );
  test('a word leaves the Kodansha lens (and any finder) for Words; a number under the Kodansha lens stays it', () => {
    const typed = lens();
    expect(typed('kkld', '分野')).toEqual({ lens: 'words' });
    expect(typed('kkld', 'もん')).toEqual({ lens: 'words' });
    expect(typed('strokes', '門')).toEqual({ lens: 'words' });
    expect(typed('kkld', '790')).toEqual({ lens: 'kkld', kkldQ: '790' });
    expect(typed('kkld', '７９０')).toEqual({ lens: 'kkld', kkldQ: '790' });
    expect(typed('kkld', '')).toEqual({ lens: 'kkld' });
    expect(typed('skip', '1-3-8')).toEqual({ lens: 'skip' });
    expect(typed('words', '門')).toEqual({ lens: 'words' });
  });
  test('the search field asks it on every keystroke and shows the lens it gives', () => {
    const page = corridorDeclarations('corridor.js', ['renderSearchPage']);
    const listener = page.slice(page.indexOf("input.addEventListener('input'"));
    expect(listener).toMatch(/typedSearchLens\(S\.searchLens, input\.value\)/u);
    expect(listener).toMatch(/S\.kdx\.kkldQ = typed\.kkldQ/u);
    expect(listener).toMatch(/S\.searchLens = typed\.lens/u);
  });
});

const mapCode = corridorDeclarations('corridor.js', [
  'KKLD_MAP_CELL',
  'KKLD_MAP_GAP',
  'renderKkldMap',
]);
const mapScene = (numbers) => `(async () => {
  document.body.innerHTML = '<div style="height: 380px"></div><div class="sheet"><div id="host"></div></div>';
  const host = document.getElementById('host');
  host.style.cssText = 'width: min(640px, calc(100vw - 32px)); margin: 0 16px';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const tx = (ja, en) => en, go = () => {}, kdxGlyphName = (c) => c, S = { kdx: {} };
  const glyphs = '一二三四五六七八九十百千万円年月日火水木金土山川田人口目耳手足力上下左右中大小本文字学生先名白赤青天気雨花草竹石貝虫犬王玉子女男町村森林空音早正立休見入出夕糸車校';
  const order = Array.from({ length: 2400 }, (_, i) => [i + 1, glyphs[i % glyphs.length]]);
  const kkldOrder = () => order;
  ${mapCode}
  const map = renderKkldMap(host, 'ed2013', null);
  const box = document.getElementById('kdx-kkld-map');
  const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  await frame();
  const out = [];
  for (const n of ${JSON.stringify(numbers)}) {
    map.light(n);
    await frame();
    const top = box.getBoundingClientRect().top;
    const cut = [...box.querySelectorAll('.kdx-kkld-cell')].filter((c) => { const r = c.getBoundingClientRect(); return r.top < top - 0.5 && r.bottom > top + 0.5; }).length;
    const lit = box.querySelector('.kdx-kkld-cell.is-lit');
    const r = lit?.getBoundingClientRect(), b = box.getBoundingClientRect();
    out.push({ n, cut, litInView: !!r && r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5 });
  }
  return out;
})()`;

for (const { width, height } of [
  { width: 1728, height: 1050 },
  { width: 390, height: 844 },
]) {
  describe(`2 · the Kodansha map at ${width} px`, () => {
    let host;
    beforeAll(async () => {
      host = await openCorridorSourcePage({ stylesheets, viewport: { width, height } });
    }, 60000);
    afterAll(async () => {
      await host?.close();
    });
    test('a lit number brings its row into view with the top row whole', async () => {
      const seen = await host.page.evaluate(mapScene([789, 800, 1, 157, 1234, 2001, 2399]));
      for (const row of seen) {
        expect(row.cut, `number ${row.n}`).toBe(0);
        expect(row.litInView, `number ${row.n}`).toBe(true);
      }
    }, 60000);
  });
}

const wordCode = corridorDeclarations('modules/drift.mjs', ['todayLearning', 'renderTodayWord']);
const pictureScene = (theme) => `(async () => {
  const root = document.documentElement;
  root.dataset.room = 'tray';
  root.dataset.liveDepth = '1';
  if (${JSON.stringify(theme)}) root.dataset.theme = ${JSON.stringify(theme)}; else delete root.dataset.theme;
  document.body.className = 'ui-bi';
  document.body.innerHTML = '<div id="app"><main></main></div>';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const tx = (ja, en) => en, bi = () => true, go = () => {}, learningItemNode = () => null;
  const todayHook = () => ({ part: '貝', shared: false, host: '購', kanji: ['購'], meaning: 'shellfish', family: 80 });
  const todayRadicalName = () => 'かいへん';
  const todayWordWhy = () => 'From today’s reading.';
  ${wordCode}
  const hero = el('section', 'today-hero');
  // since 2026-12-17 Today shows the picture of the day's reading, as drift.mjs todayScene builds it, where the skyline stood
  const scene = el('button', 'today-scene');
  const print = el('span', 'today-print');
  print.append(el('span', 'story-img'));
  scene.append(print);
  hero.append(scene);
  const head = el('header', 'today-head');
  head.append(el('p', 'eyebrow today-date', 'Tuesday · 10 Nov 2026'), el('h1', 'view-title', 'Today'));
  hero.append(head, renderTodayWord({ word: '購入', reading: 'こうにゅう', from: 'read' }));
  document.querySelector('main').append(hero);
  await document.fonts.ready;
  const picture = scene.getBoundingClientRect();
  const word = hero.querySelector('.today-dayword');
  const boxes = [];
  const walker = document.createTreeWalker(word, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    if (!t.data.trim()) continue;
    range.selectNodeContents(t);
    for (const r of range.getClientRects()) boxes.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right, text: t.data.trim().slice(0, 12) });
  }
  for (const n of word.querySelectorAll('button, a')) { const r = n.getBoundingClientRect(); boxes.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right, text: n.className }); }
  const through = boxes.filter((r) => r.bottom > picture.top && r.top < picture.bottom && r.right > picture.left && r.left < picture.right).map((r) => r.text);
  return { picture: { top: picture.top, height: picture.height }, lines: boxes.length, through };
})()`;

for (const { width, height } of [
  { width: 1728, height: 1050 },
  { width: 390, height: 844 },
]) {
  describe(`3 · Today's picture at ${width} px`, () => {
    let host;
    beforeAll(async () => {
      host = await openCorridorSourcePage({ stylesheets, viewport: { width, height } });
    }, 60000);
    afterAll(async () => {
      await host?.close();
    });
    for (const theme of ['yoru', 'nami', null]) {
      test(`the picture never runs behind the day's word (${theme || 'the default day look'})`, async () => {
        const seen = await host.page.evaluate(pictureScene(theme));
        expect(seen.lines).toBeGreaterThan(5);
        expect(seen.picture.height).toBeGreaterThan(100);
        expect(seen.through).toEqual([]);
      }, 60000);
    }
  });
}

test('returning to a search result respects a new search started before the next paint', () => {
  const src = corridorDeclarations('corridor.js', ['restoreDialogInvoker']);
  for (const action of ['none', 'input', 'row', 'other', 'departed', 'lost']) {
    let paint;
    const body = {};
    const field = { id: 'nav-search-input' },
      row = { dataset: { ix: '2' } },
      sibling = { dataset: { ix: '1' } };
    const document = {
      activeElement: body,
      body,
      querySelector: (sel) => (sel.includes('data-ix="2"') && action !== 'lost' ? row : null),
      getElementById: (id) => (id === 'nav-search-input' ? field : null),
    };
    // The joined line returns to a hit by the door identity it drew (lookup-rows findResultDoor), not by rank.
    const S = { view: 'search', stack: [], dialogInvoker: { kind: 'nav-row', key: 'door-2' } };
    const fn = vm.runInNewContext(src + ';restoreDialogInvoker', {
      requestAnimationFrame: (f) => {
        paint = f;
      },
      S,
      document,
      findResultDoor: (root, key) =>
        root === document && key === 'door-2'
          ? root.querySelector('.nav-search-row[data-ix="2"]')
          : null,
      focusProseWord: (t) => {
        document.activeElement = t;
      },
    });
    fn();
    if (action === 'input') document.activeElement = field;
    if (action === 'row') document.activeElement = sibling;
    if (action === 'other') document.activeElement = { id: 'lens' };
    if (action === 'departed') S.view = 'reader';
    const before = document.activeElement;
    paint();
    expect(document.activeElement, action).toBe(
      action === 'none' ? row : action === 'lost' ? field : before,
    );
    expect(S.dialogInvoker).toBeNull();
  }
});

/** The same search field while the full dictionary is still opening (27 Dec 2026: 博士号 typed on a first visit, Enter at
 * once). It said "Nothing found." for a word it had not looked for yet, and the Enter was lost. */
const OPENING = 'Opening the rest of the dictionary…';

describe('a search before the full dictionary has answered', () => {
  test('nothing is called not found, and no guess is offered', () => {
    const page = room();
    page.guesses.set('博士号', [food]);
    page.opening.add('博士号');
    page.write('博士号');
    expect(page.results.textContent).toBe(OPENING);
    expect(page.all()).toHaveLength(0);
    page.opening.clear();
    page.guesses.clear();
    page.redraw();
    expect(page.results.textContent).toBe('Nothing found.');
  });

  test('a word still being composed is not called not found either', () => {
    const page = room();
    page.compose(true);
    page.write('はくし');
    expect(page.results.textContent).toBe(OPENING);
    page.compose(false);
    page.offers.set('はくし', [life]);
    page.redraw();
    expect(page.all()).toHaveLength(1);
    expect(page.results.children).toHaveLength(1);
  });

  test('a row that is there already shows alone while the rest opens', () => {
    const page = room();
    page.opening.add('生物');
    page.offers.set('生物', [life]);
    page.write('生物');
    expect(page.all()).toHaveLength(1);
    expect(page.results.textContent).not.toContain(OPENING);
  });
});

describe('Enter before the full dictionary has answered', () => {
  const early = (typed) => {
    const page = room();
    page.opening.add(typed);
    page.input.focus();
    page.write(typed);
    expect(page.enter().defaultPrevented).toBe(true);
    expect(page.events).toHaveLength(0);
    return page;
  };
  const answer = (page, typed, hits) => {
    page.opening.delete(typed);
    page.offers.set(typed, hits);
    page.redraw();
  };

  test('opens the first row once it stands, and only once', () => {
    const page = early('博士号');
    page.redraw();
    expect(page.events).toHaveLength(0);
    answer(page, '博士号', [life, food]);
    expect(page.events.map((event) => event.node.seq)).toEqual([String(life.seq)]);
    page.redraw();
    expect(page.events).toHaveLength(1);
  });

  test('is taken back by typing on or by leaving the field', () => {
    const typed = early('博士号');
    typed.write('博士');
    typed.write('博士号');
    answer(typed, '博士号', [life]);
    expect(typed.events).toHaveLength(0);
    const left = early('博士号');
    left.input.emit('blur');
    answer(left, '博士号', [life]);
    expect(left.events).toHaveLength(0);
  });

  test('never opens a guess unasked; a second Enter on the shown guess does', () => {
    const page = early('博士号');
    page.guesses.set('博士号', [food]);
    answer(page, '博士号', []);
    expect(page.all()).toHaveLength(1);
    expect(page.events).toHaveLength(0);
    page.enter();
    expect(page.events.map((event) => event.node.seq)).toEqual([String(food.seq)]);
  });
});
