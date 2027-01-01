/* global process, console, URL, document, window, localStorage, HTMLMediaElement, performance, getComputedStyle, requestAnimationFrame, IDBObjectStore, setTimeout */
/** Two of the owner's musts, driven as the learner does them (2026-12-20).
 *
 * M6 · "a tapped word becomes a card in 5 seconds or less". A word tapped in an article and saved, to Review or to a
 * list he names, is a card at once: the save starts it (it waits in today's review), the save sheet says where it
 * went, and the Words room shows it as a card ("Not studied yet"), not "No card yet / Make a card", with no second
 * step. The bound runs from the tap on the word to the started card in the durable record. The same save stands behind
 * every page's Save (a word page reached from search, a kanji page, a grammar page) and behind Words' "Make a card" on a
 * word the dictionary has: each leaves a started card waiting in Today, with no draft to check, and the page's Save ▾
 * → Remove takes it back out (2026-12-21). A word missed in the reading check is saved by the app: a card at once too.
 *
 * M10 · "the level slider changes the content of the whole app: the universe, the Wall, the articles, the tests". The
 * first screen's slider is the learner's one level: moved to N5 and then N1, the sky's words change, the article
 * shelf leans to that level (the first twelve cards' mean level moves by at least one step), and the tests open on
 * it; a level card chosen in the tests moves the slider back; the level is still there after the app is opened again.
 * At N5 and N1 the reader's readings (words above the level show theirs on the "on touch" dial), today's word, Learn's
 * next sitting, the word web's word of the day and the Me goal follow it too; so do the line from another story, where the
 * grammar list opens, the list a fresh visit to the reference library opens, the timed practice's first kanji and
 * compounds, and the order of a kanji page's words, a radical page's kanji and a word page's examples. The Wall is not
 * read here (its cells are a canvas).
 *
 * The app runs as the production builder assembles it (KAIRO_SITE_DIR in CI, else assembled once for this file), at
 * the owner's window size, silent, as a fresh synthetic learner in its own browser context. Chromium by default;
 * KAIRO_BROWSER=webkit or =all runs WebKit as well. */
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';
import { fixture as ownTexts } from '../prototypes/corridor/tools/personal-fixture.mjs';
import { waitForAppRecord } from '../prototypes/corridor/tools/record-test-support.mjs';

const BROWSERS = { chromium, webkit };
const engines =
  process.env.KAIRO_BROWSER === 'all'
    ? ['chromium', 'webkit']
    : process.env.KAIRO_BROWSER === 'webkit'
      ? ['webkit']
      : ['chromium'];
const GLASS = { width: 1728, height: 1084 };
const TAP_TO_CARD_MS = 5000;
const ARTICLE = 'wikinews:1403';
const TYPES = {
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

/** A word's level as the musts' level check measures it (5 the easiest, 1 the hardest): words.json JLPT, else
 * dict.json JLPT, else its hardest kanji's Kanken band on the slider's bands. */
const DATA = new URL('../prototypes/corridor/data/share_alike/', import.meta.url);
const sourceJson = (name) => JSON.parse(readFileSync(new URL(name, DATA), 'utf8'));
const WORDS = sourceJson('words.json').words;
const DICT = sourceJson('dict.json').words;
const KANJI = sourceJson('kanji.json').kanji;
const KANKEN_BAND = {
  '10級': 5,
  '9級': 5,
  '8級': 4,
  '7級': 4,
  '6級': 3,
  '5級': 3,
  '4級': 2,
  '3級': 2,
};
function wordLevel(word) {
  const own = Number(WORDS[word]?.jlpt);
  if (own >= 1 && own <= 5) return own;
  const core = /^N([1-5])$/u.exec(String(DICT[word]?.jlpt || ''));
  if (core) return Number(core[1]);
  const bands = [...String(word || '')]
    .filter((c) => KANJI[c]?.kk)
    .map((c) => KANKEN_BAND[KANJI[c].kk] ?? 1);
  return bands.length ? Math.min(...bands) : null;
}
/** A kanji's level on the slider's bands; a text's level, as the musts' check reads one: the levels of the words.json
 * words of two or more kanji it holds. */
const kanjiLevel = (c) => (KANJI[c]?.kk ? (KANKEN_BAND[KANJI[c].kk] ?? 1) : null);
const LONG_WORDS = Object.keys(WORDS).filter(
  (w) => Number(WORDS[w].jlpt) >= 1 && [...w].length >= 2 && /^\p{Script=Han}/u.test(w),
);
function textMean(text, skip = '') {
  const levels = LONG_WORDS.filter((w) => w !== skip && String(text).includes(w)).map((w) =>
    Number(WORDS[w].jlpt),
  );
  return levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : null;
}
const CONTEXT_DECK = JSON.parse(
  readFileSync(
    new URL('../prototypes/corridor/decks/context-dense/deck.json', import.meta.url),
    'utf8',
  ),
).cards;
const ARTICLE_LEVEL = new Map(
  JSON.parse(
    readFileSync(
      new URL('../prototypes/corridor/data/articles/index.json', import.meta.url),
      'utf8',
    ),
  ).articles.map((a) => [
    String(a.title || '').replace(/\s+/gu, ''),
    Number(/N([1-5])/u.exec(a.authorLevel || '')?.[1]) || null,
  ]),
);

/** No sound from tests: media muted before it can play, speech swallowed. */
function silence() {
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
        'content-type': TYPES[extname(file)] || 'application/octet-stream',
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
  describe(`${engine} · M6 a tapped word is a card at once; M10 one level for the whole app`, () => {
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

    async function learner(viewport = GLASS) {
      const context = await browser.newContext({
        viewport,
        hasTouch: viewport.width < 600,
        serviceWorkers: 'block',
      });
      await context.addInitScript(silence);
      // nothing leaves the machine: the app's own files only
      await context.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      const page = await context.newPage();
      return { context, page };
    }

    // A locator would scroll Grammar out from behind the bottom bar, hiding a real missed tap.
    for (const [level, key, arrival] of [
      ['N1', '残酷', 'before the tap'],
      ['N5', '病気', 'after Back'],
    ]) {
      test(`Grammar stays under the finger when an example arrives ${arrival} · ${level}`, async () => {
        const { context, page } = await learner({ width: 393, height: 659 });
        let release;
        const held = new Promise((resolve) => {
          release = resolve;
        });
        try {
          await page.addInitScript(
            ({ level, key }) => {
              localStorage.setItem('kairo-exam-level-v1', level);
              window.sessionStorage.setItem(
                'bunki-word-web-walk',
                JSON.stringify([{ type: 'word', key, why: 'looked' }]),
              );
            },
            { level, key },
          );
          await page.route(
            /\/data\/(?:articles\/shelf-links|proprietary_safe\/examples\/s-\d+)\.json(?:\?|$)/,
            async (route) => {
              await held;
              await route.fallback();
            },
          );
          await page.goto(`${origin}/?room=search&ui=bi`);
          const tabs = page.locator('#primary-tabs');
          await tabs.waitFor({ state: 'visible' });
          const grammar = page.locator('#words-grammar');
          const point = await grammar.evaluate(async (door) => {
            await document.fonts.ready;
            door.scrollIntoView({ block: 'center', behavior: 'instant' });
            const r = door.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          });
          const checkPlace = async () => {
            const bar = await tabs.boundingBox();
            expect(point.y).toBeLessThan(bar.y);
            const hit = await grammar.evaluate((door, { x, y }) => {
              const r = door.getBoundingClientRect();
              return {
                live: door.contains(document.elementFromPoint(x, y)),
                y: r.y + r.height / 2,
              };
            }, point);
            expect(hit.live).toBe(true);
            expect(Math.abs(hit.y - point.y)).toBeLessThanOrEqual(2);
          };
          const arrive = async () => {
            release();
            await page.locator('.ww-pass').first().waitFor();
          };
          const open = async () => {
            await checkPlace();
            await page.touchscreen.tap(point.x, point.y);
            const chip = page.locator('main [data-glevel][aria-pressed="true"]');
            await chip.waitFor({ state: 'visible' });
            expect(await chip.getAttribute('data-glevel')).toBe(level);
          };
          await checkPlace();
          expect(await page.locator('.ww-pass').count()).toBe(0);
          if (arrival === 'before the tap') await arrive();
          await open();
          await page.locator('#back').tap();
          await page.locator('#words-grammar:focus').waitFor();
          if (arrival === 'after Back') await arrive();
          expect(await grammar.evaluate((door) => document.activeElement === door)).toBe(true);
          await open();
        } finally {
          release();
          await context.close();
        }
      }, 30000);
    }

    test('Back reveals Grammar when it opened from off screen on a short phone', async () => {
      const { context, page } = await learner({ width: 393, height: 659 });
      try {
        await page.goto(`${origin}/?room=search&ui=bi`);
        // A preview can open Grammar without first bringing the button on screen.
        const door = page.locator('#words-grammar');
        await door.evaluate((e) => e.focus({ preventScroll: true }));
        expect((await door.boundingBox()).y).toBeGreaterThan(659);
        await page.keyboard.press('Enter');
        const chip = page.locator('main [data-glevel][aria-pressed="true"]');
        await chip.waitFor({ state: 'visible' });
        const level = await chip.getAttribute('data-glevel');
        await page.locator('#back').tap();
        const button = page.locator('#words-grammar:focus');
        await button.waitFor({ state: 'visible' });
        const box = await button.boundingBox();
        expect(box.y + box.height / 2).toBeLessThan(
          (await page.locator('#primary-tabs').boundingBox()).y,
        );
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        await chip.waitFor({ state: 'visible' });
        expect(await chip.getAttribute('data-glevel')).toBe(level);
      } finally {
        await context.close();
      }
    }, 30000);

    // A card of one's own texts is drawn twice: with its answer, and again when the words of its paragraph have been looked
    // up. The second drawing used to replace the four answers between press and release, and an answer given with the mouse
    // or the space bar was lost (Chromium and WebKit, 2026-12-30). Chromium gives a finger's tap to what stands there when
    // it lifts, so a finger kept its answer there before too; it is walked here so that it stays so.
    const presses = {
      mouse: {
        down: (page, at) => page.mouse.move(at.x, at.y).then(() => page.mouse.down()),
        up: (page) => page.mouse.up(),
      },
      'space bar': {
        down: (page) =>
          page
            .locator('[data-grade="3"]')
            .focus()
            .then(() => page.keyboard.down('Space')),
        up: (page) => page.keyboard.up('Space'),
      },
      ...(engine === 'chromium' && {
        finger: {
          down: (page, at) => touch(page, 'touchStart', [at]),
          up: (page) => touch(page, 'touchEnd', []),
        },
        'finger, taken over by the phone': {
          down: (page, at) => touch(page, 'touchStart', [at]),
          up: (page) => touch(page, 'touchCancel', []),
          counts: false,
        },
      }),
      'mouse, let go beside it': {
        down: (page, at) => page.mouse.move(at.x, at.y).then(() => page.mouse.down()),
        up: (page) => page.mouse.move(195, 120).then(() => page.mouse.up()),
        counts: false,
      },
      // a menu may keep the release to itself: the page never hears that the press is over
      'right button, never let go': {
        down: (page, at) =>
          page.mouse.move(at.x, at.y).then(() => page.mouse.down({ button: 'right' })),
        up: () => {},
        counts: false,
      },
      'mouse, a menu opened on it': {
        down: (page, at) => page.mouse.move(at.x, at.y).then(() => page.mouse.down()),
        up: (page) => page.locator('[data-grade="3"]').dispatchEvent('contextmenu'),
        counts: false,
      },
      // the dictionary opens; the words wait for it to close, and the keyboard is back on the word pressed
      'mouse, on a word': {
        down: async (page) => {
          await page.locator('.pc-answer-tools [data-lookup]').first().hover();
          await page.mouse.down();
        },
        up: async (page) => {
          const word = await page.locator('.pc-answer-tools [data-lookup]').first().textContent();
          await page.mouse.up();
          await page.locator('#sheet').waitFor();
          await page.locator('#sheet').press('Escape');
          await page.locator('#sheet').waitFor({ state: 'detached' });
          await page.locator('.pc-japanese .pc-token').first().waitFor({ timeout: 5000 });
          await page.waitForFunction(
            (pressed) =>
              document.activeElement?.matches('.pc-answer-tools [data-lookup]') &&
              document.activeElement.textContent === pressed,
            word,
            { timeout: 3000 },
          );
        },
        counts: false,
      },
    };
    // one session from press to release: Chromium knows a touch only in the session that began it
    let fingers;
    async function touch(page, type, touchPoints) {
      if (type === 'touchStart') fingers = await page.context().newCDPSession(page);
      await fingers.send('Input.dispatchTouchEvent', { type, touchPoints });
    }
    for (const [how, { down, up, counts = true }] of Object.entries(presses)) {
      test(`an answer pressed while the words of one’s own paragraph arrive ${counts ? 'counts' : 'does not hold them back'} · ${how}`, async () => {
        const { context, page } = await learner({ width: 390, height: 844 });
        try {
          // the look-up is the app's own; only the moment it arrives is ours
          await page.addInitScript(() => {
            window.wordsHeld = new Promise((resolve) => {
              window.letWordsArrive = resolve;
            });
          });
          await page.route(/\/decks\/personal\/host-bridge\.mjs$/, (route) =>
            route.fulfill({
              contentType: TYPES['.mjs'],
              body: `import { createHostBridge as own } from './host-bridge.mjs?own';
                export function createHostBridge(host) {
                  const bridge = own(host);
                  return { ...bridge, async prepareLesson(...asked) {
                    const words = await bridge.prepareLesson(...asked);
                    window.wordsWait = true;
                    await window.wordsHeld;
                    return words;
                  } };
                }`,
            }),
          );
          const texts = await ownTexts();
          await page.goto(`${origin}/?entry=shelf&ui=en&deck=personal`);
          await page.locator('.pc-file').setInputFiles({
            name: 'own-texts.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(texts)),
          });
          await page.locator('[data-action="confirm-import"]').click();
          await page.locator('.pc-controls [data-action="reveal"]').click();
          await page.waitForFunction(() => window.wordsWait);
          expect(await page.locator('.pc-japanese .pc-token').count()).toBe(0);
          const card = await page.locator('[data-card]').getAttribute('data-card');
          const good = await page.locator('[data-grade="3"]').boundingBox();
          await down(page, { x: good.x + good.width / 2, y: good.y + good.height / 2 });
          await page.evaluate(() => {
            window.letWordsArrive();
            return new Promise((resolve) => setTimeout(resolve, 100));
          });
          await up(page);
          if (counts)
            await page.waitForFunction(
              (before) => document.querySelector('[data-card]')?.dataset.card !== before,
              card,
              { timeout: 5000 },
            );
          else await page.locator('.pc-japanese .pc-token').first().waitFor({ timeout: 5000 });
          const answers = await page.evaluate(`(async () => {
            const { openStore } = await import('/decks/personal/store.mjs');
            const store = await openStore();
            const { progress } = await store.get(${JSON.stringify(texts.id)});
            store.close();
            return progress.events.map((event) => event.rating);
          })()`);
          expect(answers).toEqual(counts ? [3] : []);
        } finally {
          await context.close();
        }
      }, 30000);
    }

    /** Open the article and tap content words until one opens its slip; returns the word and when it was tapped. */
    async function tapWord(page) {
      await page.goto(`${origin}/?read=${encodeURIComponent(ARTICLE)}&ui=bi`);
      await page.waitForFunction(
        () =>
          document.body.dataset.view === 'reader' &&
          document.querySelectorAll('#reader .tok.content[data-word]').length > 8,
        null,
        { timeout: 30000 },
      );
      await page.waitForTimeout(500);
      const tok = page.locator('#reader .tok.content[data-word]').nth(5);
      await tok.scrollIntoViewIfNeeded();
      // the reader's taps climb a ladder (reading, meaning, the slip): the tap that opens the slip with its Save is the
      // tap the bound runs from
      let tap = null;
      for (let i = 0; i < 4 && tap === null; i += 1) {
        tap = await answer(page, () => tok.click(), {
          drawn: '#mini-take',
          timeout: 1500,
          optional: true,
        });
      }
      expect(tap, 'a tap on the word opens its slip with Save').not.toBeNull();
      return { tap };
    }

    // The turned card of the daily review is drawn again when its word's example sentences arrive. That drawing used to
    // replace the four answers between press and release, and the answer was lost: nothing stored, the card still there
    // (mouse and space bar, Chromium and WebKit, 2026-12-30). A press that brings no click stores nothing, and the
    // sentences still come.
    let at;
    const mouse = { down: (page) => page.mouse.down(), up: (page) => page.mouse.up() };
    for (const [how, { down, up, stored = [['word:職業', 3]] }] of Object.entries({
      mouse,
      'space bar': {
        down: (page) => page.keyboard.down('Space'),
        up: (page) => page.keyboard.up('Space'),
      },
      'mouse, twice': {
        ...mouse,
        up: (page) => page.mouse.up().then(() => page.mouse.click(...at)),
      },
      'mouse, let go beside it': {
        ...mouse,
        up: (page) => page.mouse.move(5, 500).then(() => page.mouse.up()),
        stored: [],
      },
      // a menu may keep the release to itself: the page never hears that the press is over
      'right button, never let go': {
        down: (page) => page.mouse.down({ button: 'right' }),
        up: () => {},
        stored: [],
      },
    })) {
      test(`an answer pressed in Review while the example sentences arrive: ${stored.length ? 'stored once' : 'nothing stored'} · ${how}`, async () => {
        const { context, page } = await learner();
        let arrive;
        const held = new Promise((resolve) => {
          arrive = resolve;
        });
        try {
          await page.goto(`${origin}/?read=bunki-essay-n1-city&word=職業&ui=en`);
          await page.locator('#sheet-take').click();
          await page.locator('.save-place.is-review:visible, #mini-review:visible').first().click();
          await waitForAppRecord(page, (r) => r.taken.some((row) => row.id === '職業'));
          await page.route(/\/data\/proprietary_safe\/examples\//, async (route) => {
            await held;
            await route.fallback();
          });
          await page.goto(`${origin}/?entry=shelf&ui=en`);
          await page.locator('#tab-today').click();
          await page.locator('#review-start').click();
          await page.locator('#reveal').click();
          const good = page.locator('.grade-row .g-good');
          await good.focus();
          const box = await good.boundingBox();
          at = [box.x + box.width / 2, box.y + box.height / 2];
          await page.mouse.move(...at);
          const pressed = await good.elementHandle();
          await down(page);
          const examples = page.waitForResponse(/\/data\/proprietary_safe\/examples\/s-\d+\.json/);
          arrive();
          await (await examples).finished();
          await page.waitForTimeout(300);
          await up(page);
          if (stored.length)
            await waitForAppRecord(page, (r) => r.revlog.length > 0, {
              timeout: 5000,
              description: 'the answer pressed while the sentences arrived',
            });
          // the drawing waits for a press 3.2 s at most, however long it is held
          else
            await page.waitForFunction((button) => !button.isConnected, pressed, { timeout: 6000 });
          await page.waitForTimeout(900);
          const { revlog } = await waitForAppRecord(page, () => true);
          expect(revlog.map(([, id, rating]) => [id, rating])).toEqual(stored);
        } finally {
          await context.close();
        }
      }, 30000);
    }

    /** How long the app takes to answer one press, timed inside the page: from the press reaching the page (its first
     * pointerdown) until what it should bring is there, either drawn (`drawn`: the first frame that shows it) or durable
     * (`record`: the first committed write of the learner record that holds it). The five-second bound is on the app, so
     * a walk adds up these answers. The time between presses is the learner's own (here the test driver's, and typing a
     * list's name). So are the driver's checks before a press and its polling after one: timed from outside, a loaded
     * test machine carried the same walk past the bound (5188 ms; on 2026-12-21, 6025 and 5348 ms on machines running
     * every test half again as slow) while the app had answered each press at once. `wall` is the outside time, kept
     * for the log; `record` is the durable record once it holds what the press brought. */
    async function answer(page, press, until) {
      const before = await page.evaluate(
        ({ selector, durable }) => {
          const watch = { at: null, done: null, commits: [] };
          window.__cardWatch = watch;
          const mark = () => {
            if (watch.at === null) watch.at = performance.now();
          };
          window.addEventListener('pointerdown', mark, { capture: true, once: true });
          window.addEventListener('mousedown', mark, { capture: true, once: true });
          if (durable) {
            // every learner-record write committed after the press, with when it committed
            const nativePut = (window.__cardNativePut ??= IDBObjectStore.prototype.put);
            IDBObjectStore.prototype.put = function (...args) {
              const request = nativePut.apply(this, args);
              const row = args[0];
              if (
                watch.at !== null &&
                this.name === 'kairo_replication_rows' &&
                row?.kind === 'document' &&
                typeof row.text === 'string' &&
                row.text.includes('"learner-record"')
              ) {
                this.transaction.addEventListener(
                  'complete',
                  () => watch.commits.push({ at: performance.now(), text: row.text }),
                  { once: true },
                );
              }
              return request;
            };
            return false;
          }
          const shown = () =>
            [...document.querySelectorAll(selector)].some((el) => {
              const box = el.getBoundingClientRect();
              return (
                box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden'
              );
            });
          const look = () => {
            if (window.__cardWatch !== watch) return;
            if (watch.at !== null && shown()) {
              watch.done = performance.now();
              return;
            }
            requestAnimationFrame(look);
          };
          requestAnimationFrame(look);
          return shown();
        },
        { selector: until.drawn || null, durable: !!until.record },
      );
      expect(before, 'what the press brings is not there before it').toBe(false);
      const sent = Date.now();
      await press();
      if (until.record) {
        const record = await waitForAppRecord(page, until.record, {
          timeout: 15000,
          description: until.description,
        });
        const wall = Date.now() - sent;
        // the write that made it durable, as the page saw it commit
        for (let i = 0; i < 40; i += 1) {
          const { at, commits } = await page.evaluate(() => window.__cardWatch);
          const commit = commits.find(({ text }) => {
            const row = JSON.parse(text);
            return (
              row.collection === 'learner-record' && row.id === 'current' && until.record(row.value)
            );
          });
          if (commit) {
            await page.evaluate(() => {
              IDBObjectStore.prototype.put = window.__cardNativePut;
            });
            expect(commit.at).toBeGreaterThanOrEqual(at);
            return { ms: Math.round(commit.at - at), wall, record };
          }
          await page.waitForTimeout(50);
        }
        throw new Error(`the page saw no committed write holding ${until.description}`);
      }
      const handle = await page
        .waitForFunction(() => window.__cardWatch?.done ?? false, null, {
          timeout: until.timeout ?? 5000,
        })
        .catch((error) => {
          if (until.optional) return null;
          throw error;
        });
      if (!handle) return null;
      const wall = Date.now() - sent;
      const at = await page.evaluate(() => window.__cardWatch.at);
      const done = await handle.jsonValue();
      expect(done).toBeGreaterThanOrEqual(at);
      return { ms: Math.round(done - at), wall };
    }

    const savedRow = (record) => record.taken.find((row) => row.t === 'word');

    async function wordsRow(page, id) {
      await page.goto(`${origin}/?room=search&ui=bi`);
      const card = page.locator('.ws-inbox-card', { hasText: id }).first();
      await card.waitFor({ state: 'attached', timeout: 20000 });
      return (await card.innerText()).replace(/\s+/gu, ' ');
    }

    test('a tapped word saved to Review is a started card within 5 s, the sheet says where, Words shows a card', async () => {
      const { context, page } = await learner();
      try {
        const { tap } = await tapWord(page);
        const chooser = await answer(page, () => page.locator('#mini-take').click(), {
          drawn: '#mini-review',
        });
        expect(await page.locator('.save-chooser-what:visible').first().innerText()).toMatch(
          /Every saved word becomes a card/u,
        );
        const save = await answer(page, () => page.locator('#mini-review').click(), {
          record: (r) => Number.isFinite(savedRow(r)?.started),
          description: 'the saved word started as a card',
        });
        const { record } = save;
        const tapToCard = tap.ms + chooser.ms + save.ms;
        console.log(
          `[card-and-level] ${engine} tap to started card: ${tapToCard} ms (tap ${tap.ms}, chooser ${chooser.ms}, save ${save.ms}; from outside ${tap.wall + chooser.wall + save.wall} ms)`,
        );
        expect(tapToCard).toBeLessThanOrEqual(TAP_TO_CARD_MS);
        const row = savedRow(record);
        expect(record.srs).toEqual({});
        expect(record.revlog).toEqual([]);
        await expect
          .poll(() => page.locator('#mini').innerText(), { timeout: 3000 })
          .toMatch(/Saved in Review/u);

        const words = await wordsRow(page, row.id);
        expect(words).not.toMatch(/No card yet|Make a card/u);
        expect(words).toMatch(/Not studied yet/u);

        await page.goto(`${origin}/?room=tray&ui=bi`);
        await expect
          .poll(() => page.locator('#review-start').innerText(), { timeout: 15000 })
          .toMatch(/1 card waiting/u);
      } finally {
        await context.close();
      }
    }, 120000);

    test('a tapped word saved to a list he names goes there as a started card, and the sheet says so', async () => {
      const { context, page } = await learner();
      try {
        const { tap } = await tapWord(page);
        const chooser = await answer(page, () => page.locator('#mini-take').click(), {
          drawn: '.vocabulary-list-new',
        });
        const field = await answer(
          page,
          () => page.locator('.vocabulary-list-new:visible').first().click(),
          {
            drawn: '.vocabulary-list-field',
          },
        );
        // typing the list's name is the learner's own time, not the app's
        await page.locator('.vocabulary-list-field:visible').first().fill('Kitchen words');
        const save = await answer(
          page,
          () => page.locator('.vocabulary-list-create:visible').first().click(),
          {
            record: (r) =>
              Number.isFinite(savedRow(r)?.started) &&
              (r.lists?.['Kitchen words'] || []).length === 1,
            description: 'the listed word started as a card',
          },
        );
        const { record } = save;
        const tapToCard = tap.ms + chooser.ms + field.ms + save.ms;
        console.log(
          `[card-and-level] ${engine} tap to a card in a named list: ${tapToCard} ms (tap ${tap.ms}, chooser ${chooser.ms}, field ${field.ms}, save ${save.ms}; from outside ${tap.wall + chooser.wall + field.wall + save.wall} ms)`,
        );
        expect(tapToCard).toBeLessThanOrEqual(TAP_TO_CARD_MS);
        const row = savedRow(record);
        await expect
          .poll(() => page.locator('#mini').innerText(), { timeout: 3000 })
          .toMatch(/Saved in Kitchen words/u);
        const words = await wordsRow(page, row.id);
        expect(words).not.toMatch(/No card yet|Make a card/u);
      } finally {
        await context.close();
      }
    }, 120000);

    /** The page's one Save (top right) and the chooser's first place, Review: the chooser says every saved word becomes
     * a card, and within 5 s of the Review press the item is a started card in the durable record. */
    async function savePageToReview(page, find) {
      const take = page.locator('#sheet-take:visible').first();
      await take.waitFor({ state: 'visible', timeout: 20000 });
      await take.click();
      const review = page.locator('#vocabulary-list-popover .save-place.is-review:visible').first();
      await review.waitFor({ state: 'visible', timeout: 5000 });
      expect(
        await page.locator('#vocabulary-list-popover .save-chooser-what').first().innerText(),
      ).toMatch(/Every saved word becomes a card/u);
      const save = await answer(page, () => review.click(), {
        record: (r) => Number.isFinite(find(r)?.started),
        description: 'the item saved from its page started as a card',
      });
      const { record } = save;
      const saveMs = save.ms;
      expect(saveMs).toBeLessThanOrEqual(TAP_TO_CARD_MS);
      await expect
        .poll(() => page.locator('#sheet-take').first().innerText(), { timeout: 3000 })
        .toMatch(/Saved in Review/u);
      return { record, saveMs };
    }

    /** The page's Save ▾ on a saved item, then Remove: the item leaves the durable record and today's queue, and the
     * Save reads Save again. */
    async function removeFromPage(page, find, key) {
      if (!(await page.locator('#vocabulary-list-popover[data-chooser="move"]').count())) {
        await page.locator('#sheet-take:visible').first().click();
      }
      const remove = page.locator('#vocabulary-list-popover #save-chooser-remove:visible').first();
      await remove.waitFor({ state: 'visible', timeout: 5000 });
      await remove.click();
      await waitForAppRecord(page, (r) => !find(r), {
        timeout: TAP_TO_CARD_MS,
        description: 'Remove took the item out of the record',
      });
      await expect
        .poll(
          () => page.evaluate((k) => (window.__KAIRO_SRS__?.today?.().keys || []).includes(k), key),
          {
            timeout: 5000,
          },
        )
        .toBe(false);
      await expect
        .poll(() => page.locator('#sheet-take').first().innerText(), { timeout: 3000 })
        .not.toMatch(/Saved in/u);
    }

    async function cardsWaiting(page, said) {
      await page.goto(`${origin}/?room=tray&ui=bi`);
      await expect
        .poll(() => page.locator('#review-start').innerText(), { timeout: 15000 })
        .toMatch(said);
    }

    test('a word saved from its own page (search, word web, Today’s word, the skies) is a started card in Today', async () => {
      const { context, page } = await learner();
      try {
        await page.goto(`${origin}/?room=search&ui=bi`);
        const box = page.locator('#nav-search-input:visible').first();
        await box.waitFor({ state: 'visible', timeout: 30000 });
        await box.fill('学校');
        await box.press('Enter');
        const { record, saveMs } = await savePageToReview(page, (r) =>
          r.taken.find((row) => row.t === 'word' && row.id === '学校'),
        );
        console.log(
          `[card-and-level] ${engine} word page Review press to started card: ${saveMs} ms`,
        );
        // a started card, not a graded one: no schedule and no review written by the save
        expect(record.srs).toEqual({});
        expect(record.revlog).toEqual([]);
        await cardsWaiting(page, /1 card waiting/u);
      } finally {
        await context.close();
      }
    }, 120000);

    test('a word missed in the reading check is a started card in Today at once, with no grade', async () => {
      const { context, page } = await learner();
      try {
        await page.goto(`${origin}/?dojo=1&ui=bi`);
        const mode = page.locator('.focus-mode', { hasText: 'Reading check' });
        const timed = page.locator('[data-study-door="timed"]:visible');
        await mode.or(timed).first().waitFor({ state: 'visible', timeout: 30000 });
        if (!(await mode.isVisible())) await timed.click();
        await mode.click();
        await page.locator('.focus-start').click();
        const word = (await page.locator('.review-front').innerText({ timeout: 20000 })).trim();
        await page.locator('#probe-reveal').click();
        const find = (r) => r.taken.find((row) => row.t === 'word' && row.id === word);
        const { record, ms } = await answer(
          page,
          () => page.locator('[data-probe="wrong"]').click(),
          {
            record: (r) => Number.isFinite(find(r)?.started),
            description: 'the word missed in the reading check started as a card',
          },
        );
        expect(ms).toBeLessThanOrEqual(TAP_TO_CARD_MS);
        // one observation, no grade: the reading check still writes no schedule and no review
        expect(record.obslog.filter((row) => row[1] === 'probe')).toHaveLength(1);
        expect(record.srs).toEqual({});
        expect(record.revlog).toEqual([]);
        await cardsWaiting(page, /1 card waiting/u);
      } finally {
        await context.close();
      }
    }, 120000);

    test('a kanji and a grammar point saved from their pages are started cards in Today', async () => {
      const { context, page } = await learner();
      try {
        await page.goto(`${origin}/?room=search&ui=bi`);
        const box = page.locator('#nav-search-input:visible').first();
        await box.waitFor({ state: 'visible', timeout: 30000 });
        await box.fill('遺産');
        await box.press('Enter');
        const kanjiRow = page.locator('#sheet button.entry-row:visible').first();
        await kanjiRow.waitFor({ state: 'visible', timeout: 20000 });
        await kanjiRow.click();
        await savePageToReview(page, (r) => r.taken.find((row) => row.t === 'kanji'));

        await page.goto(`${origin}/?room=shelf&ui=bi`);
        await page.locator('#shelf-tools-toggle:visible').first().click({ timeout: 30000 });
        await page.locator('#grammar-link:visible').first().click({ timeout: 10000 });
        await page
          .locator('#app button.entry-row.compound:visible')
          .first()
          .click({ timeout: 20000 });
        const { record } = await savePageToReview(page, (r) =>
          r.taken.find((row) => row.t === 'grammar'),
        );
        expect(
          record.taken
            .filter((row) => Number.isFinite(row.started))
            .map((row) => row.t)
            .sort(),
        ).toEqual(['grammar', 'kanji']);
        await cardsWaiting(page, /2 cards waiting/u);
      } finally {
        await context.close();
      }
    }, 150000);

    test('a word and a kanji saved from their pages go back out with Save ▾ → Remove: not kept, no card in Today', async () => {
      const { context, page } = await learner();
      try {
        const search = async (q) => {
          await page.goto(`${origin}/?room=search&ui=bi`);
          const box = page.locator('#nav-search-input:visible').first();
          await box.waitFor({ state: 'visible', timeout: 30000 });
          await box.fill(q);
          await box.press('Enter');
        };
        const word = (r) => r.taken.find((row) => row.t === 'word' && row.id === '学校');
        await search('学校');
        await savePageToReview(page, word);
        await removeFromPage(page, word, 'word:学校');

        await search('遺産');
        const kanjiRow = page.locator('#sheet button.entry-row:visible').first();
        await kanjiRow.waitFor({ state: 'visible', timeout: 20000 });
        await kanjiRow.click();
        const kanji = (r) => r.taken.find((row) => row.t === 'kanji');
        const { record } = await savePageToReview(page, kanji);
        await removeFromPage(page, kanji, `kanji:${kanji(record).id}`);
      } finally {
        await context.close();
      }
    }, 150000);

    test('Make a card in Words on a looked-up dictionary word is a started card at once, with no draft to check', async () => {
      const { context, page } = await learner();
      try {
        await tapWord(page);
        const word = (await page.locator('#mini .mini-word').first().innerText())
          .trim()
          .split(/\s+/u)[0];
        // the look-up is written after the slip opens: Words lists it once it is kept
        await page.waitForFunction(
          (w) =>
            window.__BUNKI_STUDY_BRIDGE__
              ?.getBridge()
              .readCaptures()
              .some((c) => c?.lemma === w || c?.surface === w),
          word,
          { timeout: 15000 },
        );
        await page.goto(`${origin}/?room=search&ui=bi`);
        const card = page.locator('.ws-inbox-card', { hasText: word }).first();
        const make = card.locator('button', { hasText: /Make a card/u }).first();
        await make.waitFor({ state: 'visible', timeout: 20000 });
        const save = await answer(page, () => make.click(), {
          record: (r) =>
            Number.isFinite(r.taken.find((row) => row.t === 'word' && row.id === word)?.started),
          description: 'Make a card started the word as a card',
        });
        const { record } = save;
        const saveMs = save.ms;
        console.log(`[card-and-level] ${engine} Make a card press to started card: ${saveMs} ms`);
        expect(saveMs).toBeLessThanOrEqual(TAP_TO_CARD_MS);
        expect(record.srs).toEqual({});
        // the dictionary's own word asks for no draft: the shared journal holds no card request for it
        const requests = await page.evaluate(
          () =>
            window.__BUNKI_STUDY_BRIDGE__
              .getBridge()
              .intentJournal.readEntries()
              .filter((entry) => entry.type === 'card-request').length,
        );
        expect(requests).toBe(0);
        const words = await wordsRow(page, word);
        expect(words).not.toMatch(/No card yet|Make a card|Card to check|Card requested/u);
        expect(words).toMatch(/Not studied yet/u);
        await cardsWaiting(page, /1 card waiting/u);
      } finally {
        await context.close();
      }
    }, 120000);

    /** A word's own page, reached from search, by its spelling. */
    async function wordPage(page, word) {
      await page.goto(`${origin}/?room=search&ui=bi`);
      const box = page.locator('#nav-search-input:visible').first();
      await box.waitFor({ state: 'visible', timeout: 30000 });
      await box.fill(word);
      await page.locator('.nav-search-row', { hasText: word }).first().waitFor({ timeout: 20000 });
      await box.press('Enter');
      await page.locator('#sheet .ws-footer-status:visible').first().waitFor({ timeout: 20000 });
    }
    const pageAction = (page, id) =>
      page.locator(`#sheet [data-word-action="${id}"]:visible`).first();
    const journalTypes = (page) =>
      page.evaluate(() =>
        window.__BUNKI_STUDY_BRIDGE__
          .getBridge()
          .intentJournal.readEntries()
          .map((entry) => entry.type),
      );
    // 図書館 is in the core dictionary; 博士号 is only in the full one
    const ADDED = [
      ['a common word', '図書館', 'としょかん'],
      ['a word outside the core dictionary', '博士号', 'はくしごう'],
    ];

    test('Make a card on a word’s own page is that page’s Save: the same started card in Today, for a rare word too', async () => {
      for (const [, word] of ADDED) {
        const rows = [];
        for (const way of ['make', 'save']) {
          const { context, page } = await learner();
          try {
            await wordPage(page, word);
            const find = (r) => r.taken.find((row) => row.t === 'word' && row.id === word);
            if (way === 'make') {
              const make = pageAction(page, 'make-card');
              await make.scrollIntoViewIfNeeded();
              const save = await answer(page, () => make.click(), {
                record: (r) => Number.isFinite(find(r)?.started),
                description: `Make a card on the page of ${word} started it as a card`,
              });
              expect(save.ms).toBeLessThanOrEqual(TAP_TO_CARD_MS);
              rows.push([find(save.record), save.record.deepWords?.[word] ?? null]);
              // no card to check, no wish on the side: the page says what it says after Save
              expect(await journalTypes(page)).toEqual([]);
              await expect
                .poll(() => page.locator('#sheet-take').first().innerText(), { timeout: 3000 })
                .toMatch(/Saved in Review/u);
              await expect.poll(() => pageAction(page, 'make-card').count()).toBe(0);
            } else {
              const { record } = await savePageToReview(page, find);
              rows.push([find(record), record.deepWords?.[word] ?? null]);
            }
            await cardsWaiting(page, /1 card waiting/u);
          } finally {
            await context.close();
          }
        }
        // the two cards differ in nothing but when they were made
        const [made, saved] = rows.map(([row, meaning]) => [
          { ...row, ts: 0, started: 0 },
          meaning && { ...meaning, selection: null },
        ]);
        expect(made).toEqual(saved);
      }
    }, 240000);

    for (const [kind, word, reading] of ADDED) {
      test(`a card to check from before (${kind}): Save, Add to study and Save & study next each bring the word into Today, and Undo takes it out`, async () => {
        for (const id of ['draft-save', 'draft-add-to-study', 'draft-save-study-next']) {
          const { context, page } = await learner();
          try {
            await wordPage(page, word);
            // the card to check, as Make a card left it before this change
            await page.evaluate(
              async ([surface, kana]) => {
                const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
                await bridge.dispatchIntentAction({
                  type: 'card-request',
                  surface,
                  reading: kana,
                });
                await bridge.whenDraftJobsIdle();
              },
              [word, reading],
            );
            await wordPage(page, word);
            const press = pageAction(page, id);
            await press.scrollIntoViewIfNeeded();
            const kept = (r) => r.taken.find((row) => row.t === 'word' && row.id === word);
            const { record } = await answer(page, () => press.click(), {
              record: (r) => Number.isFinite(kept(r)?.started),
              description: `${id} kept ${word} as a started card`,
            });
            expect(record.srs).toEqual({});
            await expect.poll(() => journalTypes(page)).toEqual(['card-request', 'draft-confirm']);
            await cardsWaiting(page, /1 card waiting/u);
            // the app was opened again since: Undo still knows the card it made
            await wordPage(page, word);
            const undo = pageAction(page, 'undo');
            await undo.scrollIntoViewIfNeeded();
            await undo.click();
            await waitForAppRecord(page, (r) => !kept(r), {
              timeout: 15000,
              description: `Undo took ${word} back`,
            });
          } finally {
            await context.close();
          }
        }
      }, 240000);
    }

    test('a classical radical’s page has the same Save: the radical is a started part card in Today', async () => {
      const { context, page } = await learner();
      try {
        await page.goto(`${origin}/?room=search&ui=bi`);
        const box = page.locator('#nav-search-input:visible').first();
        await box.waitFor({ state: 'visible', timeout: 30000 });
        await box.fill('遺産');
        await box.press('Enter');
        const kanjiRow = page.locator('#sheet button.entry-row:visible').first();
        await kanjiRow.waitFor({ state: 'visible', timeout: 20000 });
        await kanjiRow.click();
        const tile = page.locator('#sheet button.kj-part-tile:visible', { hasText: '辶' }).first();
        await tile.waitFor({ state: 'visible', timeout: 20000 });
        await tile.click();
        await page.locator('#sheet.radical-page').waitFor({ state: 'attached', timeout: 20000 });
        const { record, saveMs } = await savePageToReview(page, (r) =>
          r.taken.find((row) => row.t === 'radical' && row.id === '辶'),
        );
        console.log(
          `[card-and-level] ${engine} radical page Review press to started card: ${saveMs} ms`,
        );
        expect(record.srs).toEqual({});
        await cardsWaiting(page, /1 card waiting/u);
      } finally {
        await context.close();
      }
    }, 120000);

    test('a deck card’s own word the dictionary has gets the same Save, not “Already in this deck”: a started card in Today', async () => {
      const { context, page } = await learner();
      try {
        await page.goto(`${origin}/?deck=n1&ui=bi`);
        await page.locator('#kp-start:visible').first().click({ timeout: 30000 });
        await page.locator('#kp-reveal:visible').first().click({ timeout: 15000 });
        const own = page.locator('#kp-card .kp-sentence .kp-target.kp-tok').first();
        await own.waitFor({ state: 'visible', timeout: 15000 });
        await own.click();
        await page.locator('#mini[data-from="deck"]').waitFor({ state: 'visible', timeout: 10000 });
        expect(await page.locator('#mini .mini-note').count()).toBe(0);
        // the band's word is drawn a character at a time (its innerText breaks between them): read its text
        const word = ((await page.locator('#mini .mini-word').first().textContent()) || '').replace(
          /\s+/gu,
          '',
        );
        const take = page.locator('#mini-take:visible').first();
        await take.waitFor({ state: 'visible', timeout: 5000 });
        await take.click();
        const review = page
          .locator('#vocabulary-list-popover .save-place.is-review:visible')
          .first();
        await review.waitFor({ state: 'visible', timeout: 5000 });
        const save = await answer(page, () => review.click(), {
          record: (r) =>
            Number.isFinite(r.taken.find((row) => row.t === 'word' && row.id === word)?.started),
          description: 'the deck’s own word saved to Review started as a card',
        });
        console.log(
          `[card-and-level] ${engine} deck’s own word Review press to started card: ${save.ms} ms`,
        );
        expect(save.ms).toBeLessThanOrEqual(TAP_TO_CARD_MS);
        expect(save.record.srs).toEqual({});
        await expect
          .poll(() => page.locator('#mini-take').first().innerText(), { timeout: 3000 })
          .toMatch(/Saved in Review/u);
        await cardsWaiting(page, /1 card waiting/u);
      } finally {
        await context.close();
      }
    }, 120000);

    test('the words of a deck card’s usage note open like the passage’s, and a tap on one is no answer', async () => {
      const { context, page } = await learner();
      try {
        await page.goto(`${origin}/?deck=n2&ui=bi`);
        await page.locator('#kp-start:visible').first().click({ timeout: 30000 });
        // most words have a note, not every one: the first card with one
        const note = page.locator('#kp-card .kp-note').first();
        for (let i = 0; i < 8; i += 1) {
          await page.locator('#kp-reveal:visible').first().click({ timeout: 15000 });
          await page.locator('.kp-answer').first().waitFor({ state: 'visible', timeout: 15000 });
          if (await note.count()) break;
          await page.locator('#kp-grade-good').click();
        }
        const count = await page.locator('.kp-count').first().innerText();
        const words = note.locator('.japanese-lookup-word');
        await expect.poll(() => words.count(), { timeout: 10000 }).toBeGreaterThan(2);
        // the first and the last word stand nearest the card's edges, where a tap on the paper answers. A word of the
        // prose shows its reading first, then its English, then its slip (the word ladder)
        const slip = page.locator('#mini');
        for (const word of [words.first(), words.last()]) {
          await page.waitForTimeout(500);
          const answer = async () =>
            `${await slip.isVisible()} ${await word.getAttribute('data-ladder-rung')}`;
          for (let tap = 0; tap < 3 && !(await slip.isVisible()); tap += 1) {
            const before = await answer();
            await word.click();
            // the first press waits for the dictionary, and a busy machine takes seconds over it: the next press comes
            // after the answer to this one, as a reader's does. A press without any answer shows below
            for (let wait = 0; wait < 60 && (await answer()) === before; wait += 1)
              await page.waitForTimeout(250);
            await page.waitForTimeout(400);
            expect(await page.locator('.kp-count').first().innerText(), 'the tap answered').toBe(
              count,
            );
          }
          expect(await slip.isVisible(), 'the word’s slip never opened').toBe(true);
          await page.keyboard.press('Escape');
          await slip.waitFor({ state: 'detached', timeout: 10000 });
          expect(await page.locator('.kp-answer:visible').count(), 'the card turned back').toBe(1);
        }
      } finally {
        await context.close();
      }
    }, 120000);

    /** The SRS Study Room's first card, turned over: its frame and the card back's words, read once they are split for good
     * (they are split again when the room's dictionary is open). */
    async function studyRoomBack(page) {
      await page.goto(`${origin}/?room=tray&ui=bi`);
      await page.locator('#primary-tabs #tab-study-room:visible').first().click({ timeout: 30000 });
      await expect
        .poll(() => page.frames().some((f) => /decks\/player\/shared-frame\.html/u.test(f.url())), {
          timeout: 20000,
        })
        .toBe(true);
      const room = page.frames().find((f) => /decks\/player\/shared-frame\.html/u.test(f.url()));
      await room.locator('[data-start]:visible').first().click({ timeout: 30000 });
      await room.locator('section.study[data-study="front"]:visible').waitFor({ timeout: 15000 });
      const reveal = room.locator('[data-card][data-reveal]:visible').first();
      if (await reveal.count()) await reveal.click();
      else await room.locator('body').press('Space');
      await room.locator('section.study[data-study="back"]:visible').waitFor({ timeout: 15000 });
      // 聞い stands by itself only after that second split; a word pressed before it may be gone with the next one
      await room.locator('button.word[data-word="聞い"]').first().waitFor({ timeout: 40000 });
      const words = await room
        .locator('button.word[data-word]')
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.word));
      return { room, words };
    }

    /** A word touched in the room opens Bunki's own page of it, and the room's small box gives way. */
    async function openRoomWord(page, room, w) {
      await room.locator(`button.word[data-word="${w}"]`).first().click();
      const sheet = page.locator('#sheet:visible');
      await sheet.locator('.headword').first().waitFor({ timeout: 10000 });
      await room
        .locator('aside.word-popover')
        .first()
        .waitFor({ state: 'detached', timeout: 10000 });
      // the covered card may ask for the keyboard at any moment (the engine gives it the focus with every redraw):
      // the page gets it back, or Escape and its other keys would do nothing
      await room.evaluate(() => document.querySelector('section.study [data-card]').focus());
      await expect
        .poll(() =>
          page.evaluate(() => document.hasFocus() && !!document.activeElement?.closest('#sheet')),
        )
        .toBe(true);
      return sheet;
    }
    /** Undo on the short message: the press takes the card back and leaves the keyboard with the page, from that moment on. */
    async function undoKeepsTheKeys(page) {
      const onPage = () => page.evaluate(() => !!document.activeElement?.closest('#sheet'));
      await expect.poll(onPage, { timeout: 5000 }).toBe(true);
      await page.locator('#reader-toast-action:visible').click({ timeout: 5000 });
      expect(await onPage(), 'the keyboard stays with the page').toBe(true);
    }
    const roomPassage = (room) =>
      room.locator('section.study[data-study="back"] .passage').first().innerText();
    /** One step back from that page: the room's card stands turned over as it did, with the keyboard on it. */
    async function backToRoomCard(page, room, passage, back = () => page.keyboard.press('Escape')) {
      await back();
      await page.locator('#sheet').waitFor({ state: 'detached', timeout: 10000 });
      await room.locator('section.study[data-study="back"]:visible').waitFor({ timeout: 10000 });
      expect(await roomPassage(room), 'the same card').toBe(passage);
      await expect
        .poll(() => room.evaluate(() => !!document.activeElement?.matches('[data-card]')))
        .toBe(true);
    }

    test('the SRS Study Room’s Make a card and Unknown are started cards in Today at once; Undo takes the card back', async () => {
      const { context, page } = await learner();
      const today = () => page.evaluate(() => window.__KAIRO_SRS__?.today?.().keys || []);
      try {
        const { room, words } = await studyRoomBack(page);
        const inDictionary = [...new Set(words)].filter(
          (w) => w.length > 1 && DICT[w] && /\p{Script=Han}/u.test(w),
        );
        expect(inDictionary.length, 'two dictionary words on the card back').toBeGreaterThanOrEqual(
          2,
        );
        const [made, unknown] = inDictionary;
        const passage = await roomPassage(room);
        const startedCard = (w) => (r) =>
          Number.isFinite(r.taken.find((row) => row.t === 'word' && row.id === w)?.started);

        // Make a card: one press on the word's page, timed from it to the started card in the durable record
        let sheet = await openRoomWord(page, room, made);
        const make = sheet.locator('button[data-word-action="make-card"]').first();
        await make.waitFor({ state: 'visible', timeout: 5000 });
        const save = await answer(
          page,
          async () => {
            await page.evaluate(() => {
              if (window.__cardWatch.at === null) window.__cardWatch.at = performance.now();
            });
            await make.click();
          },
          {
            record: startedCard(made),
            description: 'the room’s Make a card started the word as a card',
          },
        );
        console.log(
          `[card-and-level] ${engine} Study Room Make a card press to started card: ${save.ms} ms`,
        );
        expect(save.ms).toBeLessThanOrEqual(TAP_TO_CARD_MS);
        expect(save.record.srs).toEqual({});
        await expect.poll(today, { timeout: 5000 }).toContain(`word:${made}`);
        // the page says the word is saved, and offers no second card
        await sheet.locator('#sheet-take[aria-pressed="true"]').waitFor({ timeout: 5000 });
        expect(await sheet.locator('button[data-word-action="make-card"]').count()).toBe(0);

        // Undo takes back the card that press made, and the page offers Make a card again
        await undoKeepsTheKeys(page);
        await waitForAppRecord(page, (r) => !startedCard(made)(r), {
          timeout: TAP_TO_CARD_MS,
          description: 'the room’s Undo took the card back out',
        });
        await expect.poll(today, { timeout: 5000 }).not.toContain(`word:${made}`);
        await sheet.locator('button[data-word-action="make-card"]').waitFor({ timeout: 5000 });

        // Unknown asks for a card: it is a started card too, with no "still being connected"
        await backToRoomCard(page, room, passage);
        sheet = await openRoomWord(page, room, unknown);
        await sheet.locator('button[data-familiarity-tap="unknown"]').click({ timeout: 5000 });
        await waitForAppRecord(page, startedCard(unknown), {
          timeout: TAP_TO_CARD_MS,
          description: 'the room’s Unknown started the word as a card',
        });
        await expect.poll(today, { timeout: 5000 }).toContain(`word:${unknown}`);
        for (const place of [page, room])
          expect(await place.locator('body').innerText()).not.toMatch(
            /still being connected|通信は準備中/u,
          );
        // Undo takes that card back as well, and the room's card stands as it did
        await undoKeepsTheKeys(page);
        await waitForAppRecord(page, (r) => !startedCard(unknown)(r), {
          timeout: TAP_TO_CARD_MS,
          description: 'Undo took the card Unknown made back out',
        });
        await expect.poll(today, { timeout: 5000 }).not.toContain(`word:${unknown}`);
        await page.evaluate(() => document.activeElement.blur()); // Escape reaches the body after focus is lost.
        await backToRoomCard(page, room, passage);
      } finally {
        await context.close();
      }
    }, 180000);

    test('the SRS Study Room’s Make a card on a form that is no headword (聞い of 聞いて) keeps its dictionary form 聞く: Saved, a started card in Today; Undo takes it back', async () => {
      const { context, page } = await learner();
      const today = () => page.evaluate(() => window.__KAIRO_SRS__?.today?.().keys || []);
      const startedCard = (w) => (r) =>
        Number.isFinite(r.taken.find((row) => row.t === 'word' && row.id === w)?.started);
      try {
        expect(DICT['聞い'], '聞い is no headword').toBeUndefined();
        expect(DICT['聞く'], '聞く is one').toBeTruthy();
        const { room, words } = await studyRoomBack(page);
        expect(words, 'the first card back says 聞いて').toContain('聞い');
        const passage = await roomPassage(room);
        const sheet = await openRoomWord(page, room, '聞い');
        const make = sheet.locator('button[data-word-action="make-card"]').first();
        await make.waitFor({ state: 'visible', timeout: 5000 });
        const save = await answer(
          page,
          async () => {
            await page.evaluate(() => {
              if (window.__cardWatch.at === null) window.__cardWatch.at = performance.now();
            });
            await make.click();
          },
          {
            record: startedCard('聞く'),
            description: 'the room’s Make a card on 聞い started 聞く as a card',
          },
        );
        console.log(
          `[card-and-level] ${engine} Study Room Make a card on 聞い press to started 聞く: ${save.ms} ms`,
        );
        expect(save.ms).toBeLessThanOrEqual(TAP_TO_CARD_MS);
        expect(save.record.srs).toEqual({});
        expect(save.record.taken.some((row) => row.id === '聞い')).toBe(false);
        await expect.poll(today, { timeout: 5000 }).toContain('word:聞く');
        // the page says the word is saved, and offers no second card
        await sheet.locator('#sheet-take[aria-pressed="true"]').waitFor({ timeout: 5000 });
        expect(await sheet.locator('button[data-word-action="make-card"]').count()).toBe(0);

        await undoKeepsTheKeys(page);
        await waitForAppRecord(page, (r) => !startedCard('聞く')(r), {
          timeout: TAP_TO_CARD_MS,
          description: 'the room’s Undo took 聞く back out',
        });
        await expect.poll(today, { timeout: 5000 }).not.toContain('word:聞く');
        await sheet.locator('button[data-word-action="make-card"]').waitFor({ timeout: 5000 });
        await backToRoomCard(page, room, passage, () => page.locator('#sheet-back').click());
      } finally {
        await context.close();
      }
    }, 180000);

    test('the slider moves the sky, the shelf and the tests at once; a test level moves the slider; it is kept', async () => {
      const { context, page } = await learner();
      const slider = page.locator('#lvl');
      const value = async () => Number(await slider.getAttribute('aria-valuenow'));
      const atHome = async () => {
        await page.locator('#bar-home').click();
        await slider.waitFor({ state: 'visible', timeout: 15000 });
      };
      async function setLevel(index) {
        await slider.focus();
        for (let i = 0; i < 8 && (await value()) !== index; i += 1) {
          await page.keyboard.press((await value()) < index ? 'ArrowDown' : 'ArrowUp');
          await page.waitForTimeout(250);
        }
        expect(await value()).toBe(index);
        // the slider says its level to the app on its own (no further step)
        await expect
          .poll(() => page.evaluate(() => localStorage.getItem('kairo-exam-level-v1')), {
            timeout: 5000,
          })
          .toBe(`N${index}`);
      }
      const sky = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('#drift-layer #sky .word')]
            .map((w) => (w.querySelector('.base') || w).textContent.trim())
            .filter(Boolean),
        );
      async function shelfMean() {
        await page.locator('#primary-tabs #tab-read').click();
        await expect
          .poll(
            () =>
              page.evaluate(
                () =>
                  [...document.querySelectorAll('.level-chip[data-level]')].filter(
                    (e) => e.getBoundingClientRect().height > 0,
                  ).length,
              ),
            { timeout: 20000 },
          )
          .toBeGreaterThanOrEqual(12);
        const levels = await page.evaluate(() =>
          [...document.querySelectorAll('.level-chip[data-level]')]
            .filter((e) => e.getBoundingClientRect().height > 0)
            .slice(0, 12)
            .map((e) => Number(/N([1-5])/u.exec(e.dataset.level)?.[1])),
        );
        const known = levels.filter(Number.isFinite);
        return known.reduce((a, b) => a + b, 0) / known.length;
      }
      async function testLevel() {
        await page.locator('#primary-tabs #tab-learn').click();
        await page.locator('button.study-door[data-study-door="mock"]').first().click();
        const chosen = page.locator('.exam-level-card[aria-pressed="true"]');
        await chosen.waitFor({ state: 'visible', timeout: 20000 });
        return chosen.getAttribute('data-exam-level');
      }
      try {
        await page.goto(`${origin}/?ui=bi`);
        await slider.waitFor({ state: 'visible', timeout: 30000 });
        await page.waitForTimeout(1000);

        // the sky's words, once a tide has settled (the last one's words leave within a second)
        const overlap = (a, b) => {
          const shared = a.filter((w) => b.includes(w)).length;
          return shared / (a.length + b.length - shared || 1);
        };
        await setLevel(5);
        await page.waitForTimeout(2000);
        await expect.poll(async () => (await sky()).length, { timeout: 10000 }).toBeGreaterThan(8);
        const sky5 = await sky();
        const mean5 = await shelfMean();
        expect(await testLevel()).toBe('N5');

        await atHome();
        await setLevel(1);
        await page.waitForTimeout(2000);
        await expect
          .poll(
            async () => {
              const now = await sky();
              return now.length > 8 ? overlap(now, sky5) : 1;
            },
            { timeout: 10000 },
          )
          .toBeLessThan(0.5);
        const mean1 = await shelfMean();
        expect(await testLevel()).toBe('N1');
        console.log(
          `[card-and-level] ${engine} shelf mean level: N5 ${mean5.toFixed(2)}, N1 ${mean1.toFixed(2)}`,
        );
        expect(mean5 - mean1).toBeGreaterThanOrEqual(1);

        // a level card in the tests is the same level: the slider stands there when he goes home
        await page.locator('.exam-level-card[data-exam-level="N3"]').click();
        await expect
          .poll(() =>
            page.locator('.exam-level-card[aria-pressed="true"]').getAttribute('data-exam-level'),
          )
          .toBe('N3');
        await atHome();
        expect(await value()).toBe(3);

        await setLevel(4);
        await page.reload();
        await slider.waitFor({ state: 'visible', timeout: 30000 });
        await expect.poll(value, { timeout: 10000 }).toBe(4);
        expect(await testLevel()).toBe('N4');
      } finally {
        await context.close();
      }
    }, 180000);

    // M10 · the owner on the change tour (2026-12-20): "LEVEL SLIDER IS SUPPOSSED TO ADJUST TNE ENTIRETY OF ALL THE
    // CONTENTS, from artile, to kanji to words to sky to whatever!!!!!!"
    test('the slider moves the reader’s readings, today’s word, Learn’s next sitting, the word web and the Me goal', async () => {
      const { context, page } = await learner();
      const slider = page.locator('#lvl');
      const value = async () => Number(await slider.getAttribute('aria-valuenow'));
      async function setLevel(index) {
        await page.goto(`${origin}/?ui=bi`);
        await slider.waitFor({ state: 'visible', timeout: 30000 });
        await page.waitForTimeout(800);
        await slider.focus();
        for (let i = 0; i < 8 && (await value()) !== index; i += 1) {
          await page.keyboard.press((await value()) < index ? 'ArrowDown' : 'ArrowUp');
          await page.waitForTimeout(250);
        }
        await expect
          .poll(() => page.evaluate(() => localStorage.getItem('kairo-exam-level-v1')), {
            timeout: 5000,
          })
          .toBe(`N${index}`);
      }
      async function read(settled) {
        // the reader on the "on touch" dial (the default): readings shown before any tap
        await page.goto(`${origin}/?read=${encodeURIComponent(ARTICLE)}&ui=bi`);
        await page.waitForFunction(
          () =>
            document.body.dataset.view === 'reader' &&
            document.querySelectorAll('#reader .tok.content[data-word]').length > 8,
          null,
          { timeout: 30000 },
        );
        await page.waitForTimeout(500);
        const readings = await page.evaluate(() => ({
          dial: document.body.dataset.furigana,
          shown: [...document.querySelectorAll('#reader rt')].filter(
            (rt) =>
              rt.getBoundingClientRect().height > 0 &&
              getComputedStyle(rt).visibility !== 'hidden' &&
              !rt.classList.contains('hidden-rt'),
          ).length,
        }));
        await page.goto(`${origin}/?room=tray&ui=bi`);
        const dayWord = page.locator('.today-dayword .dw-glyph').first();
        await dayWord.waitFor({ state: 'attached', timeout: 20000 });
        const word = await page.evaluate(() =>
          [...document.querySelectorAll('.today-dayword .dw-glyph .dw-k')]
            .map((e) => e.textContent)
            .join(''),
        );
        await page.goto(`${origin}/?room=dojo&ui=bi`);
        const card = page.locator('.learn-card-text').first();
        await card.waitFor({ state: 'attached', timeout: 20000 });
        // the decks' summaries arrive one by one after the first draw and the stage is drawn again with each: what it
        // settles on is read (a stage that never reaches the level fails here)
        await expect.poll(() => card.innerText(), { timeout: 20000 }).toMatch(settled);
        const upNext = (await card.innerText()).replace(/\s+/gu, ' ');
        await page.goto(`${origin}/?room=search&ui=bi`);
        const web = page.locator('section[data-ww-centre]').first();
        await web.waitFor({ state: 'attached', timeout: 20000 });
        const centre = String(await web.getAttribute('data-ww-centre'))
          .split(':')
          .slice(1)
          .join(':');
        await page.goto(`${origin}/?room=me&ui=bi`);
        const seal = page.locator('.me-n1-seal').first();
        await seal.waitFor({ state: 'attached', timeout: 20000 });
        const goal = (await seal.innerText()).trim();
        return { ...readings, word, upNext, centre, goal };
      }
      try {
        await setLevel(5);
        // at N5: the kanji course's unit, never an N2 or N1 deck; at N1: the N1 deck
        const n5 = await read(/^(?![\s\S]*(N[12]|No saved words to review yet))/u);
        await setLevel(1);
        const n1 = await read(/N1/u);
        console.log(
          `[card-and-level] ${engine} M10 at N5 ${JSON.stringify(n5)}; at N1 ${JSON.stringify(n1)}`,
        );
        // reader: words above N5 show their readings; at N1 no word is above the level
        expect(n5.dial).toBe('1');
        expect(n5.shown).toBeGreaterThan(20);
        expect(n1.shown).toBe(0);
        // today's word: from the level's reading, nearest the level
        expect(wordLevel(n5.word)).toBeGreaterThanOrEqual(4);
        expect(wordLevel(n1.word)).toBeLessThanOrEqual(2);
        // Learn's next sitting: the N1 deck at N1; below the decks, no N2 or N1 deck
        expect(n1.upNext).toMatch(/N1/u);
        expect(n5.upNext).not.toMatch(/N[12]/u);
        // the word web's word of the day, at the level (nothing looked up in this profile)
        expect(wordLevel(n5.centre)).toBe(5);
        expect(wordLevel(n1.centre)).toBe(1);
        // Me: no goal chosen, the plate shows the learner's level
        expect(n5.goal).toBe('N5');
        expect(n1.goal).toBe('N1');
      } finally {
        await context.close();
      }
    }, 240000);

    // M10, the next six (build plan items 9 to 14): what each offers first is nearest the learner's level
    test('the slider moves the line from another story, grammar, the reference library, the timed practice and the kanji, radical and word pages', async () => {
      const { context, page } = await learner();
      const slider = page.locator('#lvl');
      const value = async () => Number(await slider.getAttribute('aria-valuenow'));
      async function setLevel(index) {
        await page.goto(`${origin}/?ui=bi`);
        await slider.waitFor({ state: 'visible', timeout: 30000 });
        await page.waitForTimeout(800);
        await slider.focus();
        for (let i = 0; i < 8 && (await value()) !== index; i += 1) {
          await page.keyboard.press((await value()) < index ? 'ArrowDown' : 'ArrowUp');
          await page.waitForTimeout(250);
        }
        await expect
          .poll(() => page.evaluate(() => localStorage.getItem('kairo-exam-level-v1')), {
            timeout: 5000,
          })
          .toBe(`N${index}`);
      }
      /** Learn's timed practice in one mode: its line, and the first card's kanji or compound. */
      async function timed(nth) {
        await page.goto(`${origin}/?room=dojo&ui=bi`);
        const modes = page.locator('#app main button.focus-mode');
        await modes.nth(2).waitFor({ state: 'attached', timeout: 20000 });
        // Learn draws its stage again as the decks' summaries arrive: a press it drew over is pressed again
        await expect
          .poll(
            async () => {
              if ((await modes.nth(nth).getAttribute('aria-pressed')) !== 'true')
                await modes
                  .nth(nth)
                  .click({ timeout: 5000 })
                  .catch(() => {});
              return modes.nth(nth).getAttribute('aria-pressed');
            },
            { timeout: 20000, intervals: [500] },
          )
          .toBe('true');
        const line = (await modes.nth(nth).locator('.focus-mode-sub').innerText()).trim();
        await page.locator('#app main button:has-text("Start a")').first().click();
        const front = page.locator('#app main .review-front').first();
        await front.waitFor({ state: 'visible', timeout: 20000 });
        return { line, front: (await front.innerText()).trim() };
      }
      async function read() {
        // the line from another story (Me): the stories its lines come from
        await page.goto(`${origin}/?room=me&ui=bi`);
        await page.locator('#page-light-fresh').click();
        // one line first; "Compare lines" shows the pair with the stories they come from
        await page.locator('#app main .pl-show').first().click({ timeout: 30000 });
        await page.locator('.pl-cite').first().waitFor({ state: 'visible', timeout: 30000 });
        const stories = await page.evaluate(() =>
          [...document.querySelectorAll('.pl-cite')].map((e) => e.textContent.replace(/\s+/gu, '')),
        );
        // Words: grammar opens on a level
        await page.goto(`${origin}/?room=search&ui=bi`);
        await page.locator('#words-grammar').click();
        const chip = page.locator('[data-glevel][aria-pressed="true"]');
        await chip.waitFor({ state: 'attached', timeout: 20000 });
        const grammar = await chip.getAttribute('data-glevel');
        // Learn: the reference library opens a list; its Back leads to the library's front page
        await page.goto(`${origin}/?room=dojo&ui=bi`);
        await page.locator('button.study-door[data-study-door="levels"]').first().click();
        const library = page.locator('#reference-library');
        await expect
          .poll(() => library.getAttribute('data-view'), { timeout: 20000 })
          .toBe('collection');
        const list = (await page.locator('#reference-title').innerText()).trim();
        await page.locator('#reference-back').click();
        await expect
          .poll(() => library.getAttribute('data-view'), { timeout: 10000 })
          .toBe('overview');
        // Learn: the timed practice, kanji only and the reading check
        const kanjiOnly = await timed(1);
        const check = await timed(2);
        // the kanji page of 日: its first six words; its radical page: the first group's kanji
        await page.goto(`${origin}/?kanji=%E6%97%A5&ui=bi`);
        const row = page.locator('#sheet .kj-words .row-word').first();
        await row.waitFor({ state: 'visible', timeout: 20000 });
        const compounds = await page.evaluate(() =>
          [...document.querySelectorAll('#sheet .kj-words .row-word')].slice(0, 6).map((e) =>
            [...e.childNodes]
              .filter((n) => !n.classList?.contains('row-reading'))
              .map((n) => n.textContent)
              .join(''),
          ),
        );
        await page
          .locator('#sheet button:has-text("Radical"), #sheet a:has-text("Radical")')
          .first()
          .click();
        const tile = page.locator('#sheet .radical-grid .cat-cell[data-kanji]').first();
        await tile.waitFor({ state: 'visible', timeout: 20000 });
        const radical = await page.evaluate(() =>
          Array.from(
            document
              .querySelector('#sheet .radical-grid')
              .querySelectorAll('.cat-cell[data-kanji]'),
            (e) => e.dataset.kanji,
          ),
        );
        // the word page of 開催 (from search): its first example
        await page.goto(`${origin}/?room=search&ui=bi`);
        await page.locator('#nav-search-input').waitFor({ state: 'visible', timeout: 20000 });
        await page.fill('#nav-search-input', '開催');
        await page.press('#nav-search-input', 'Enter');
        await page.waitForSelector('.sheet[data-node="word:開催"]', { timeout: 20000 });
        const example = page.locator('#sheet .example').first();
        await expect
          .poll(async () => (await example.count()) && (await example.innerText()).trim(), {
            timeout: 20000,
          })
          .toBeTruthy();
        const firstExample = (await example.innerText()).split(/[A-Za-z]/u)[0].replace(/\s+/gu, '');
        return { stories, grammar, list, kanjiOnly, check, compounds, radical, firstExample };
      }
      try {
        await setLevel(5);
        const n5 = await read();
        await setLevel(1);
        const n1 = await read();
        console.log(
          `[card-and-level] ${engine} M10 (9-14) at N5 ${JSON.stringify({ ...n5, radical: n5.radical.slice(0, 8).join('') })}; at N1 ${JSON.stringify({ ...n1, radical: n1.radical.slice(0, 8).join('') })}`,
        );
        // the line from another story: from a story at or near the level (the graded stories reach N3)
        const storyLevels = (r) => r.stories.map((t) => ARTICLE_LEVEL.get(t)).filter(Boolean);
        expect(storyLevels(n5).length).toBeGreaterThan(0);
        expect(storyLevels(n1).length).toBeGreaterThan(0);
        expect(Math.min(...storyLevels(n5))).toBeGreaterThanOrEqual(4);
        expect(Math.min(...storyLevels(n1))).toBeLessThanOrEqual(3);
        expect(n1.stories).not.toEqual(n5.stories);
        // grammar opens on the level; the reference library on the level's JLPT vocabulary list
        expect(n5.grammar).toBe('N5');
        expect(n1.grammar).toBe('N1');
        expect(n5.list).toMatch(/JLPT · N5 · Vocabulary/u);
        expect(n1.list).toMatch(/JLPT · N1 · Vocabulary/u);
        // the timed practice starts at the level's Kanken grades, and the kanji drill's line says where it starts
        expect(kanjiLevel(n5.kanjiOnly.front)).toBe(5);
        expect(kanjiLevel(n1.kanjiOnly.front)).toBe(1);
        expect(n5.kanjiOnly.line).toBe('from N5');
        expect(n1.kanjiOnly.line).toBe('from N1');
        const hardest = (w) => Math.min(...[...w].map(kanjiLevel).filter((x) => x != null));
        expect(hardest(n5.check.front)).toBe(5);
        expect(hardest(n1.check.front)).toBe(1);
        // the kanji page's words and the radical page's kanji, nearest the level first
        const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
        expect(mean(n5.compounds.map(wordLevel).filter(Boolean))).toBeGreaterThanOrEqual(4);
        expect(mean(n1.compounds.map(wordLevel).filter(Boolean))).toBeLessThanOrEqual(2);
        // the radical page's first group: at the level first, then outward; nothing removed
        const away = (want) => (c) => (kanjiLevel(c) == null ? 9 : Math.abs(kanjiLevel(c) - want));
        const outward = (list, want) =>
          list.map(away(want)).every((d, i, all) => !i || all[i - 1] <= d);
        expect(kanjiLevel(n5.radical[0])).toBe(5);
        expect(kanjiLevel(n1.radical[0])).toBe(1);
        expect(outward(n5.radical, 5)).toBe(true);
        expect(outward(n1.radical, 1)).toBe(true);
        expect([...n1.radical].sort()).toEqual([...n5.radical].sort());
        // the word page's first example: an easier sentence at N5 than at N1
        expect(n5.firstExample).not.toBe(n1.firstExample);
        expect(textMean(n5.firstExample, '開催')).toBeGreaterThan(
          textMean(n1.firstExample, '開催'),
        );
      } finally {
        await context.close();
      }
    }, 300000);

    // M10, the next batch (build plan items 15 and 16): the thesaurus, the idioms, the kanji finder, the kanji course and
    // the context cards lead with what is nearest the level; nothing removed
    test('the slider moves the thesaurus, the idioms, the kanji finder, the kanji course and the context cards', async () => {
      const { context, page } = await learner();
      const slider = page.locator('#lvl');
      const value = async () => Number(await slider.getAttribute('aria-valuenow'));
      async function setLevel(index) {
        await page.goto(`${origin}/?ui=bi`);
        await slider.waitFor({ state: 'visible', timeout: 30000 });
        await page.waitForTimeout(800);
        await slider.focus();
        for (let i = 0; i < 8 && (await value()) !== index; i += 1) {
          await page.keyboard.press((await value()) < index ? 'ArrowDown' : 'ArrowUp');
          await page.waitForTimeout(250);
        }
        await expect
          .poll(() => page.evaluate(() => localStorage.getItem('kairo-exam-level-v1')), {
            timeout: 5000,
          })
          .toBe(`N${index}`);
      }
      /** Words → one of its rooms: waits for the room itself (the search room has lens buttons of its own) */
      async function words(door, view, ready) {
        await page.goto(`${origin}/?room=search&ui=bi`);
        await page.locator(door).click({ timeout: 20000 });
        await page.waitForFunction((v) => document.body.dataset.view === v, view, {
          timeout: 20000,
        });
        await page.locator(ready).first().waitFor({ state: 'attached', timeout: 20000 });
      }
      async function read() {
        await words('#words-web', 'thesaurus', '.thes-head[data-thes]');
        const thesaurus = await page.evaluate(() =>
          [...document.querySelectorAll('.thes-head[data-thes]')].map((e) => e.dataset.thes),
        );
        await words('#words-idioms', 'yoji', '[data-yoji]');
        const idioms = await page.evaluate(() =>
          [...document.querySelectorAll('[data-yoji]')].slice(0, 20).map((e) => e.dataset.yoji),
        );
        await words('#words-kanji', 'kanjidex', '.kdx-lenses:not(#search-lenses) .kdx-lens');
        const lens = (
          await page
            .locator('.kdx-lenses:not(#search-lenses) .kdx-lens[aria-pressed="true"]')
            .innerText()
        ).trim();
        const grade = await page.evaluate(
          () => document.querySelector('#app main [data-kk]')?.dataset.kk || null,
        );
        await page.goto(`${origin}/?room=dojo&ui=bi`);
        await page.locator('button.study-door[data-study-door="lessons"]').first().click();
        await page
          .locator('[data-kanji-course-unit]')
          .first()
          .waitFor({ state: 'attached', timeout: 20000 });
        const lessons = await page.evaluate(() => ({
          front: [...document.querySelectorAll('[data-kanji-course-unit]')]
            .filter((e) => !e.closest('[hidden]'))
            .map((e) => e.dataset.kanjiCourseUnit),
          all: document.querySelectorAll('[data-kanji-course-unit]').length,
          toggle: document.getElementById('kanji-course-below-toggle')?.textContent.trim() || null,
        }));
        await page.goto(`${origin}/?deck=context&ui=bi`);
        await page.locator('.cd-btn.cd-primary').first().click({ timeout: 30000 });
        const card = page.locator('[data-voice-card]').first();
        await card.waitFor({ state: 'attached', timeout: 20000 });
        const id = (await card.getAttribute('data-voice-card')).replace(/^context-dense\./u, '');
        const deckCard = CONTEXT_DECK.find((c) => c.id === id);
        return { thesaurus, idioms, lens, grade, lessons, contextCard: deckCard?.target ?? id };
      }
      try {
        await setLevel(5);
        const n5 = await read();
        await setLevel(3);
        const n3 = await read();
        await setLevel(1);
        const n1 = await read();
        const brief = (r) => ({
          ...r,
          thesaurus: r.thesaurus.slice(0, 4),
          idioms: r.idioms.slice(0, 4),
        });
        console.log(
          `[card-and-level] ${engine} M10 (15-16) at N5 ${JSON.stringify(brief(n5))}; at N3 ${JSON.stringify(brief(n3))}; at N1 ${JSON.stringify(brief(n1))}`,
        );
        // the thesaurus: the first group's head word at the level; the same groups at both
        expect(wordLevel(n5.thesaurus[0])).toBe(5);
        expect(wordLevel(n1.thesaurus[0])).toBe(1);
        // the idioms: the first twenty at the level
        expect(n5.idioms.map(wordLevel)).toEqual(Array(20).fill(5));
        expect(n1.idioms.map(wordLevel)).toEqual(Array(20).fill(1));
        // the kanji finder opens its level lens on the level's easiest grade
        expect(n5.lens).toMatch(/level/iu);
        expect(n5.grade).toBe('10級');
        expect(n3.grade).toBe('6級');
        expect(n1.grade).toBe('準2級');
        // the kanji course: at N3 the units all below N3 wait behind one line; nothing removed; at N5 and N1 none waits
        expect(n3.lessons.front).toEqual(['sound-clues', 'shiki-shoku']);
        expect(n3.lessons.toggle).toMatch(/11 units easier than N3/u);
        expect(n3.lessons.all).toBe(n5.lessons.all);
        expect(n5.lessons.toggle).toBeNull();
        expect(n1.lessons.toggle).toBeNull();
        expect(n5.lessons.front.length).toBe(n5.lessons.all);
        // the context cards: the first new card's word at (or nearest) the level
        expect(wordLevel(n5.contextCard)).toBe(5);
        expect(wordLevel(n1.contextCard)).toBe(1);
      } finally {
        await context.close();
      }
    }, 300000);
  });
}
