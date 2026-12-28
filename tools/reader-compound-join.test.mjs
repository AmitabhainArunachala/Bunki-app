/* global URL, process, document, window, innerHeight, requestAnimationFrame, HTMLMediaElement */
/** The reader cut 自動車 into 自動|車 and 半導体 into 半|導体 (owed repair 2, 2026-11-10). The cuts come from the
 * article data, tokenized ahead of time into short units; the reader now joins a run of kanji pieces into the one
 * core-dictionary word they spell, read as they read (readerCompoundEnd). The actual reader functions are lifted from
 * the corridor source and run over the real articles and the real core dictionary. */
import { readFileSync, existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import vm from 'node:vm';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';

const read = (path) => readFileSync(new URL(path, CORRIDOR), 'utf8');
const json = (path) => JSON.parse(read(path));
const declarations = corridorDeclarations;

const dict = json('data/share_alike/dict.json').words;
const reader = vm.createContext({ D: { dict } });
vm.runInContext(
  [
    declarations('corridor.js', ['KATA_TO_HIRA_OFFSET', 'kataToHira']),
    declarations(
      'modules/dictionary.mjs',
      ['READER_COMPOUND_POS', 'readerCompoundEnd', 'readerJoinedToken', 'readerRenderedTokens'],
      ['READER_COMPOUND_POS', 'readerCompoundEnd', 'readerJoinedToken'],
    ),
  ].join('\n'),
  reader,
);
const rendered = (p) => vm.runInContext('readerRenderedTokens', reader)(p, null);
const article = (file) => json(`data/articles/${file}`);
const shelf = () => {
  const index = json('data/articles/index.json').articles;
  const known = new Set(index.map((row) => row.id));
  const candidates = json('data/articles/library-candidates/index.json')
    .candidateRows.filter(
      (row) => row.libraryCandidate?.installable === false && !known.has(row.id),
    )
    .map((row) => ({ ...row, file: `library-candidates/${row.file}` }));
  return [...index, ...candidates].filter((row) =>
    existsSync(new URL(`data/articles/${row.file}`, CORRIDOR)),
  );
};
const surfaces = (p) => rendered(p).map(({ token }) => token.s);
const piece = (s, p, r) => ({ s, b: s, p, r, f: [{ t: s, r }], c: p === '名詞' });

describe('the reader joins a word the tokenizer cut', () => {
  const chip = article('bunki-read-n2-japan-us-chip-fab.json');

  test('自動車 and 半導体 are one door each, read and glossed as the word', () => {
    const rows = rendered(chip);
    expect(rows[0].index).toBe(0);
    expect(rows[0].token).toMatchObject({
      s: '自動車',
      b: '自動車',
      c: true,
      r: 'じどうしゃ',
      readerSourceEnd: 1,
    });
    expect(rows[0].token.f).toEqual([
      { t: '自動', r: 'じどう' },
      { t: '車', r: 'しゃ' },
    ]);
    expect(rows[1].token.s).toBe('、');
    const words = surfaces(chip);
    expect(words).toContain('半導体');
    expect(words).not.toContain('自動');
    expect(words).not.toContain('導体');
  });

  test('a particle never joins: 今日 + は stays two, in a made-up line and in every article', () => {
    expect(
      surfaces({ tokens: [piece('今日', '名詞', 'きょう'), piece('は', '助詞', 'は')] }),
    ).toEqual(['今日', 'は']);
    for (const row of shelf()) {
      const p = article(row.file);
      for (const { token } of rendered(p)) expect(token.s).not.toBe('今日は');
    }
  }, 60_000);

  test('a counter after a number and the run after an unjoined prefix stay as cut', () => {
    // 七年|後: 年 is the number's counter (年後 is a word, but not here)
    expect(
      surfaces({
        tokens: [
          piece('七', '名詞', 'なな'),
          piece('年', '接尾辞', 'ねん'),
          piece('後', '接尾辞', 'ご'),
        ],
      }),
    ).toEqual(['七', '年', '後']);
    // 駄菓子|屋: 駄 belongs to 駄菓子, which the core lacks, so 菓子屋 is not read out of it
    expect(
      surfaces({
        tokens: [
          piece('駄', '接頭辞', 'だ'),
          piece('菓子', '名詞', 'かし'),
          piece('屋', '接尾辞', 'や'),
        ],
      }),
    ).toEqual(['駄', '菓子', '屋']);
    // and a paragraph start is a wall
    expect(
      surfaces({
        tokens: [piece('自動', '名詞', 'じどう'), piece('車', '接尾辞', 'しゃ')],
        paras: [1],
      }),
    ).toEqual(['自動', '車']);
  });

  test('every join over the shelf is a core word, read as its pieces read, inside one paragraph', () => {
    let joins = 0;
    const articles = shelf();
    for (const row of articles) {
      const p = article(row.file);
      const breaks = new Set(p.paras || []);
      for (const { index, token } of rendered(p)) {
        if (token.readerSourceEnd === undefined || !token.c) continue;
        joins += 1;
        const pieces = p.tokens.slice(index, token.readerSourceEnd + 1);
        for (let k = index + 1; k <= token.readerSourceEnd; k += 1)
          expect(breaks.has(k)).toBe(false);
        for (const part of pieces) {
          expect(['名詞', '接頭辞', '接尾辞', '形状詞']).toContain(part.p);
          // a piece is written in kanji; a prefix or a suffix may be written in kana (お and さん of お父さん)
          if (!/^[\p{Script=Han}々〆ヶ]+$/u.test(part.s)) {
            expect(['接頭辞', '接尾辞'], `${token.s}: ${part.s}`).toContain(part.p);
            expect(part.s, token.s).toMatch(/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u);
          }
        }
        // and the word they make holds a kanji: kana alone is never joined here
        expect(token.s).toMatch(/[\p{Script=Han}々〆ヶ]/u);
        expect(dict[token.s], token.s).toBeTruthy();
        expect(vm.runInContext('kataToHira', reader)(dict[token.s].r)).toBe(token.r);
      }
    }
    expect(articles.length).toBeGreaterThan(250);
    expect(joins).toBeGreaterThan(1000);
  }, 120000);
});

/* M12 · in mhlw:stf-newpage_76340, し of タイアップします (する) sat on the screen's last line. Its first tap showed its
 * English under it, under the tab bar; the second tap, for its card, landed on the bar and the card never came. The
 * ladder's English rung (ladderGlossRung) now brings the word with its English up onto the glass (layersOnGlass). */
describe("a word's English rung stays clear of the tab bar", () => {
  const rung = (wordBottom, { tabs = true, dock = null } = {}) => {
    const scrolls = [];
    const fixed = (top, height, { left = 0, right = 1280 } = {}) => ({
      getBoundingClientRect: () => ({ top, bottom: top + height, height, left, right }),
    });
    // M20 · the bookmark dock stands just over the bar: across the reading (a narrow window) or beside it (a wide one)
    const nodes = {
      '#primary-tabs': tabs ? fixed(940, 60) : null,
      '.reader-place-dock': dock ? fixed(870, 70, dock) : null,
    };
    const anchor = {
      isConnected: true,
      dataset: {},
      getBoundingClientRect: () => ({
        top: wordBottom - 49,
        bottom: wordBottom,
        height: 49,
        left: 400,
        right: 430,
      }),
    };
    const box = {
      innerHeight: 1000,
      window: { scrollY: 3000, scrollTo: (options) => scrolls.push(options.top) },
      document: {
        documentElement: { scrollHeight: 9000 },
        querySelector: (selector) => nodes[selector] || null,
      },
      getComputedStyle: () => ({ position: 'fixed' }),
    };
    vm.runInNewContext(
      `let ladderCleanupGeneration = 0;\n${declarations('corridor.js', ['layersOnGlass', 'ladderGlossRung'])}\n` +
        'out = ladderGlossRung;',
      box,
    );
    const visit = { anchor, gloss: () => null };
    expect(box.out(visit)).toBe('gloss');
    expect(anchor.dataset.ladderRung).toBe('gloss');
    return scrolls;
  };
  test('a word whose English stands under the tab bar is brought up just above it', () => {
    // the word and its English end at 970; the bar's top is 940; the reading keeps 8 px over the bar
    expect(rung(970)).toEqual([3000 + 38]);
  });
  test('a word already clear of the bar, or a page with no bar, does not move', () => {
    expect(rung(900)).toEqual([]);
    expect(rung(990, { tabs: false })).toEqual([]);
  });
  test('the bookmark dock across the reading is a floor; a dock beside the word is not', () => {
    // the dock's top is 870: the word ending at 900 rises to 8 px over it; the same word beside a chip stays put
    expect(rung(900, { dock: { left: 0, right: 1280 } })).toEqual([3000 + 38]);
    expect(rung(900, { dock: { left: 1400, right: 1616 } })).toEqual([]);
  });
});

/* M20 · the same walk in the app as built, at three windows. At 1627 px and below (a laptop window, every phone) the
 * reading's bookmark dock is a solid bar just over the tab bar. Tap 1 made the word the current take, the dock came up
 * over the word and its English, and taps 2 and 3 landed on the dock: no card. At 1728 the dock is a chip in the margin
 * and the walk worked. Silent, nothing leaves the machine; Chromium by default, KAIRO_BROWSER=webkit or =all for WebKit. */
const LAST_LINE = {
  article: 'mhlw:stf-newpage_76340',
  suru: '#reader span.tok.content[data-index="83"]', // し of タイアップします: its English, then the card for する
  kanja: '#reader span.tok.content[data-index="95"]', // 患者: its reading, its English, then its card
  middle: '#reader span.tok.content[data-index="70"]', // 連続, tapped in the middle of the screen
};
const LAST_LINE_WINDOWS = [
  { name: '1728 wide with a mouse', viewport: { width: 1728, height: 1000 } },
  { name: '1280x800 with a mouse', viewport: { width: 1280, height: 800 } },
  { name: '390x844 with touch', viewport: { width: 390, height: 844 }, touch: true },
];
const SITE_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
};

/** In the page: the word, its English, what a tap at each would land on, the bookmark dock and the card. */
function lastLineLook(selector) {
  const token = document.querySelector(selector);
  const name = (node) =>
    node
      ? `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}${typeof node.className === 'string' && node.className.trim() ? `.${node.className.trim().split(/\s+/).join('.')}` : ''}`
      : 'nothing';
  const box = (node) => {
    const r = node.getBoundingClientRect();
    return {
      top: r.top,
      bottom: r.bottom,
      left: r.left,
      right: r.right,
      height: r.height,
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
    };
  };
  const at = (b) => document.elementFromPoint(b.x, b.y);
  const word = box(token.querySelector('.tok-word') || token);
  const en = token.querySelector('.tok-en');
  const english = en && en.getBoundingClientRect().height ? box(en) : null;
  const here = document.getElementById('reader-place-here');
  const dockNode = here && here.closest('.reader-place-dock');
  const dock = dockNode && dockNode.getBoundingClientRect().height ? box(dockNode) : null;
  const card = document.querySelector('#mini .mini-word');
  return {
    word,
    english,
    englishText: english ? en.textContent.trim() : '',
    onWord: name(at(word)),
    wordOpen: token.contains(at(word)),
    onEnglish: english ? name(at(english)) : '',
    englishOpen: english ? token.contains(at(english)) : null,
    dock,
    dockReachable: dock ? here.contains(at(box(here))) : null,
    barTop: document.getElementById('primary-tabs')?.getBoundingClientRect().top ?? innerHeight,
    scrollY: window.scrollY,
    rung: token.dataset.ladderRung || '',
    card: card && card.getBoundingClientRect().height ? card.textContent.trim() : '',
  };
}
/** In the page: set the word in the middle of the screen, or its foot 6 px over the lowest fixed thing across it (the
 * tab bar, or the bookmark dock where it stands across the reading). */
function lastLinePlace([selector, where]) {
  const r = document.querySelector(selector).getBoundingClientRect();
  const bar = document.getElementById('primary-tabs').getBoundingClientRect().top;
  const d = document.querySelector('.reader-place-dock')?.getBoundingClientRect();
  const floor = d && d.height && d.left < r.right && d.right > r.left ? Math.min(bar, d.top) : bar;
  const by = where === 'middle' ? r.top + r.height / 2 - innerHeight / 2 : r.bottom - (floor - 6);
  window.scrollBy({ top: by, behavior: 'instant' });
}
/** No sound from tests: media muted before it can play, speech swallowed. */
function lastLineSilence() {
  try {
    const media = HTMLMediaElement.prototype;
    const play = media.play;
    media.play = function () {
      this.muted = true;
      this.volume = 0;
      return play.call(this);
    };
    if (window.speechSynthesis)
      Object.getPrototypeOf(window.speechSynthesis).speak = function () {};
  } catch {
    /* a window without media has nothing to silence */
  }
}

describe('a word on the last line opens its card at every window, and the bookmark stays clear of it', () => {
  const BROWSERS = { chromium, webkit };
  const engines =
    process.env.KAIRO_BROWSER === 'all'
      ? ['chromium', 'webkit']
      : process.env.KAIRO_BROWSER === 'webkit'
        ? ['webkit']
        : ['chromium'];
  let server;
  let origin;
  beforeAll(async () => {
    const site = resolveCorridorSite();
    server = createServer(async (request, response) => {
      let path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
      if (path.endsWith('/')) path += 'index.html';
      const file = normalize(join(site, path));
      try {
        if (!file.startsWith(site + sep)) throw new Error('not served');
        const body = await readFile(file);
        response.writeHead(200, {
          'content-type': SITE_TYPES[extname(file)] || 'application/octet-stream',
        });
        response.end(body);
      } catch {
        response.writeHead(404);
        response.end();
      }
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    origin = `http://127.0.0.1:${server.address().port}`;
  }, 180000);
  afterAll(async () => {
    if (server) await new Promise((done) => server.close(done));
  });

  for (const engine of engines) {
    describe(engine, () => {
      let browser;
      beforeAll(async () => {
        browser = await BROWSERS[engine].launch({
          headless: true,
          args: engine === 'chromium' ? ['--mute-audio'] : [],
        });
      }, 60000);
      afterAll(async () => {
        await browser?.close();
      });

      /** A fresh learner at this window with the article open; its helpers drive the word as a finger or a mouse does. */
      async function reading(glass) {
        const context = await browser.newContext({
          viewport: glass.viewport,
          ...(glass.touch ? { hasTouch: true, isMobile: true } : {}),
          serviceWorkers: 'block',
        });
        await context.addInitScript(lastLineSilence);
        await context.route('**/*', (route) =>
          new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
        );
        const page = await context.newPage();
        const look = (selector) => page.evaluate(lastLineLook, selector);
        const settle = () =>
          page.evaluate(
            () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
          );
        const place = async (selector, where) => {
          await page.evaluate(lastLinePlace, [selector, where]);
          await settle();
        };
        const tap = async (selector, rung) => {
          const before = await look(selector);
          expect(before.wordOpen, `the tap lands on the word, not on ${before.onWord}`).toBe(true);
          if (glass.touch) await page.touchscreen.tap(before.word.x, before.word.y);
          else await page.mouse.click(before.word.x, before.word.y);
          if (rung)
            await page.waitForFunction(
              ([s, r]) => document.querySelector(s)?.dataset.ladderRung === r,
              [selector, rung],
              { timeout: 5000 },
            );
          await settle();
          return look(selector);
        };
        // the English row fills as the dictionary answers; then it stands in the open, nothing over it
        const english = async (selector, when) => {
          await expect
            .poll(async () => (await look(selector)).englishText, { timeout: 5000 })
            .not.toBe('');
          const seen = await look(selector);
          expect(
            seen.englishOpen,
            `${when}: the English is in the open, not under ${seen.onEnglish}`,
          ).toBe(true);
          return seen;
        };
        // the bookmark dock, while it shows, lies over neither the word nor its English, and stands on the screen in reach
        const clear = (seen, when) => {
          expect(seen.dock, `${when}: the word is chosen, so its bookmark shows`).not.toBeNull();
          for (const part of [seen.word, seen.english].filter(Boolean)) {
            const over =
              seen.dock.left < part.right &&
              seen.dock.right > part.left &&
              seen.dock.top < part.bottom &&
              seen.dock.bottom > part.top;
            expect(over, `${when}: the bookmark dock lies over the word or its English`).toBe(
              false,
            );
          }
          expect(
            seen.dock.top >= 0 && seen.dock.bottom <= seen.barTop + 1,
            `${when}: the bookmark is on the screen`,
          ).toBe(true);
          expect(seen.dockReachable, `${when}: the bookmark is in reach, nothing over it`).toBe(
            true,
          );
        };
        const card = (selector, word) =>
          expect
            .poll(async () => (await look(selector)).card, {
              timeout: 5000,
              message: `the card for ${word} opens`,
            })
            .toMatch(new RegExp(`^${word}`, 'u'));
        await page.goto(`${origin}/?read=${encodeURIComponent(LAST_LINE.article)}`);
        await page.waitForFunction(
          (s) => document.body.dataset.view === 'reader' && !!document.querySelector(s),
          LAST_LINE.suru,
          { timeout: 30000 },
        );
        return { context, page, look, place, tap, english, clear, card };
      }

      for (const glass of LAST_LINE_WINDOWS) {
        test(`${glass.name}: first tap its English in the open, next tap its card; the bookmark in reach`, async () => {
          const { context, page, look, place, tap, english, clear, card } = await reading(glass);
          try {
            // 1 · no word chosen yet: する's word 6 px over the tab bar
            await place(LAST_LINE.suru, 'last');
            expect(
              (await look(LAST_LINE.suru)).dock,
              'no word is chosen yet, so no bookmark',
            ).toBeNull();
            await tap(LAST_LINE.suru, 'gloss');
            let seen = await english(LAST_LINE.suru, 'after tap 1');
            expect(seen.englishText).toBe('to do');
            clear(seen, 'after tap 1');
            await tap(LAST_LINE.suru, '');
            await card(LAST_LINE.suru, 'する');
            // the card closed, the word is still the chosen one: its bookmark is back, clear of it and in reach
            await page.keyboard.press('Escape');
            await expect
              .poll(async () => (await look(LAST_LINE.suru)).card, { timeout: 5000 })
              .toBe('');
            clear(await look(LAST_LINE.suru), 'the card closed');

            // 2 · a word in the middle of the screen does not move when tapped; the bookmark now stands for it
            await place(LAST_LINE.middle, 'middle');
            const still = (await look(LAST_LINE.middle)).scrollY;
            seen = await tap(LAST_LINE.middle, 'reading');
            expect(seen.scrollY, 'a word in the middle of the screen does not move').toBe(still);

            // 3 · the bookmark already up: 患者 just over it (over the tab bar where it stands aside), all three rungs
            await place(LAST_LINE.kanja, 'last');
            clear(await tap(LAST_LINE.kanja, 'reading'), '患者 after tap 1');
            await tap(LAST_LINE.kanja, 'gloss');
            clear(await english(LAST_LINE.kanja, '患者 after tap 2'), '患者 after tap 2');
            await tap(LAST_LINE.kanja, '');
            await card(LAST_LINE.kanja, '患者');
          } finally {
            await context.close();
          }
        }, 120000);

        test(`${glass.name}: a word read first on the last line, its reading, its English, its card`, async () => {
          const { context, look, place, tap, english, clear, card } = await reading(glass);
          try {
            // no word chosen yet: 患者 6 px over the tab bar; its reading's tap brings the bookmark up
            await place(LAST_LINE.kanja, 'last');
            expect(
              (await look(LAST_LINE.kanja)).dock,
              'no word is chosen yet, so no bookmark',
            ).toBeNull();
            clear(await tap(LAST_LINE.kanja, 'reading'), 'after tap 1, its reading');
            await tap(LAST_LINE.kanja, 'gloss');
            clear(await english(LAST_LINE.kanja, 'after tap 2'), 'after tap 2');
            await tap(LAST_LINE.kanja, '');
            await card(LAST_LINE.kanja, '患者');
          } finally {
            await context.close();
          }
        }, 120000);
      }
    });
  }
});
