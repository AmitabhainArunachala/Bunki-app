/* global process, console, URL, document, window, localStorage, HTMLMediaElement, performance, getComputedStyle, requestAnimationFrame, IDBObjectStore */
/** Two of the owner's musts, driven as the learner does them (2026-12-20).
 *
 * M6 · "a tapped word becomes a card in 5 seconds or less". A word tapped in an article and saved, to Review or to a
 * list he names, is a card at once: the save starts it (it waits in today's review), the save sheet says where it
 * went, and the Words room shows it as a card ("Not studied yet"), not "No card yet / Make a card", with no second
 * step. The bound runs from the tap on the word to the started card in the durable record. The same save stands behind
 * every page's Save (a word page reached from search, a kanji page, a grammar page) and behind Words' "Make a card" on a
 * word the dictionary has: each leaves a started card waiting in Today, with no draft to check, and the page's Save ▾
 * → Remove takes it back out (2026-12-21).
 *
 * M10 · "the level slider changes the content of the whole app: the universe, the Wall, the articles, the tests". The
 * first screen's slider is the learner's one level: moved to N5 and then N1, the sky's words change, the article
 * shelf leans to that level (the first twelve cards' mean level moves by at least one step), and the tests open on
 * it; a level card chosen in the tests moves the slider back; the level is still there after the app is opened again.
 * The Wall is not read here (its cells are a canvas).
 *
 * The app runs as the production builder assembles it (KAIRO_SITE_DIR in CI, else assembled once for this file), at
 * the owner's window size, silent, as a fresh synthetic learner in its own browser context. Chromium by default;
 * KAIRO_BROWSER=webkit or =all runs WebKit as well. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';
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

    async function learner() {
      const context = await browser.newContext({ viewport: GLASS, serviceWorkers: 'block' });
      await context.addInitScript(silence);
      // nothing leaves the machine: the app's own files only
      await context.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      const page = await context.newPage();
      return { context, page };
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
  });
}
