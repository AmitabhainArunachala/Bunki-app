/* global document, window, process, URL, console, innerHeight */
// The word page in a browser, opened as a reader opens it: a word touched in its article, its card, its page. The kind,
// the level and the forms that stand there belong to the word whose meaning the page shows. Every word of every article
// is counted without a browser (tools/entry-own-facts.test.mjs); here eight of them are looked at on the page itself.
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import { lookAgain, saidAgain } from '../scripts/prototype/second-try.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const BROWSERS = !!process.env.CI || !!process.env.BUNKI_BROWSER;

/** As the reader draws it, its article and its place there, its meaning; then what its page must say. */
const PLACES = [
  [
    'いる',
    'wikinews:1403',
    350,
    'to be (of animate objects)',
    'Ichidan verb',
    'N5',
    'います いて いた いない いられる いれば いよう いさせる いろ',
  ],
  [
    'いる',
    'bunki-graded-n3-feel-jingu-forest',
    545,
    'to be needed',
    'Godan verb',
    'N5',
    'いります いって いった いらない いれる いれば いろう いられる いらせる いれ',
  ],
  [
    '居り',
    'aozora:049966-1',
    82,
    'to be (animate)',
    'Godan verb',
    'N4',
    '居ります 居って 居った 居らない 居れる 居れば 居ろう 居られる 居らせる 居れ',
  ],
  ['ある', 'wikinews:1403', 139, 'to be', 'Godan verb', null, ''],
  ['私', 'aozora:051034', 961, 'I', 'Pronoun', null, ''],
  ['月', 'wikinews:1403', 3, 'month (of the year)', null, 'N5', ''],
  [
    '問わ',
    'wikinews:20090',
    388,
    'to ask',
    'Godan verb',
    'N3',
    '問います 問うて 問うた 問わない 問える 問えば 問おう 問われる 問わせる 問え',
  ],
  [
    'なさ',
    'mhlw:stf-newpage_76126',
    176,
    'to do',
    'Godan verb',
    'N2',
    'なします なして なした なさない なせる なせば なそう なされる なさせる なせ',
  ],
].map(([drawn, article, at, meaning, kind, level, forms]) => ({
  drawn,
  article,
  at,
  meaning,
  says: { kind, level, forms: forms ? forms.split(' ') : [] },
}));
const [TO_BE, NEEDED] = PLACES;

/** The fault as it was: a row of our lists counts for every entry that is spelled like it. */
const OWN_ROW = 'readings.some((r) => reads(row, r, form)) && rowMeansEntry(item, row)';
const GUIDE = readFileSync(join(CORRIDOR, 'modules/word-guide.mjs'), 'utf8');

it('the planted fault still finds its line', () => {
  expect(GUIDE.split(OWN_ROW)).toHaveLength(2);
});

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** The app from its source, with the compiled modules a build would add. */
function startSite() {
  const compiled = new Map(
    buildCorridorModules(REPO).map((entry) => [entry.path.replace(/^\/+/, ''), entry.bytes]),
  );
  compiled.set(
    'build-identity.json',
    JSON.stringify({ schemaVersion: 1, product: 'KAIRO', files: [] }),
  );
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    if (path.endsWith('/dict-v2/index.json')) await slowLine;
    const rel = path === '/' ? 'index.html' : path.replace(/^\/+/, '');
    const file = resolve(CORRIDOR, rel);
    if (!file.startsWith(CORRIDOR + sep) || (!compiled.has(rel) && !existsSync(file))) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(compiled.get(rel) ?? readFileSync(file));
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () =>
      done({ server, origin: `http://127.0.0.1:${server.address().port}` }),
    ),
  );
}

let server;
let origin;
/** While this is a promise, the list of the full dictionary waits for it (a slow line). */
let slowLine = null;
beforeAll(async () => {
  if (BROWSERS) ({ server, origin } = await startSite());
}, 120_000);
afterAll(async () => {
  await new Promise((done) => (server ? server.close(done) : done()));
});

/** A drawn word without the reading and the English that may stand with it. */
function wordWithoutReading(word) {
  const bare = word.cloneNode(true);
  for (const more of bare.querySelectorAll('rt, rp, .tok-en')) more.remove();
  return bare.textContent.trim();
}

/** What the open page says beside the meaning. */
function factsOnThePage() {
  const texts = (selector) =>
    [...document.querySelectorAll(`#sheet ${selector}`)].map((one) => one.textContent.trim());
  const level = texts('.entry-facts > *').find((text) => /^JLPT N\d/u.test(text));
  const kind = texts('.entry-facts > .entry-fact').find((text) => !/^\d+ kanji$|^JLPT/u.test(text));
  return {
    kind: kind || null,
    level: level?.slice(5, 7) || null,
    forms: texts('.conj-table .conj-form'),
  };
}

/** The lines a reader sees on the open page, each with its place on the screen. */
function linesInSight() {
  return [...document.querySelectorAll('#sheet :is(h1, h2, h3, h4, p, li, button)')]
    .filter((one) => one.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
    .map((one) => {
      const { top, bottom, height } = one.getBoundingClientRect();
      const text = one.textContent.trim().replace(/\s+/gu, ' ').slice(0, 40);
      return {
        key: `${one.tagName} ${text}`,
        top,
        seen: height > 0 && bottom > 60 && top < innerHeight - 70,
      };
    })
    .filter((line) => line.seen);
}

describe.skipIf(!BROWSERS).each([
  ['chromium', chromium, ['--mute-audio']],
  ['webkit', webkit, []],
])('a word touched in its article, %s', (name, engine, args) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({ headless: true, args });
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });

  /**
   * One word, looked at on a phone, with the one second try the test browser gets when it itself gives up on opening a
   * page (scripts/prototype/second-try.mjs). `before` is told the visitor's context, before the app is opened.
   */
  const lookAt = (place, look, before = async () => {}, beforeEntry) =>
    lookAgain(
      async () => {
        const context = await browser.newContext({
          viewport: { width: 393, height: 852 },
          deviceScaleFactor: 2,
          hasTouch: true,
          serviceWorkers: 'block',
        });
        try {
          // tests are silent: no voice request leaves the page
          await context.route('**/v1/audio/**', (route) =>
            route.request().method() === 'POST' ? route.abort() : route.continue(),
          );
          await context.addInitScript(() => {
            if (!window.location.origin.startsWith('http')) return;
            window.localStorage.setItem('kairo-ui-lang', 'en');
            window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
            window.localStorage.setItem('kairo-word-ladder-demo-v1', '1');
          });
          await before(context);
          const page = await context.newPage();
          page.setDefaultTimeout(30_000);
          const errors = [];
          page.on('pageerror', (e) => errors.push(e.message));
          await openWord(page, place, beforeEntry);
          await look(page);
          expect(errors).toEqual([]);
        } finally {
          await context.close();
        }
      },
      async () => {
        await browser.close().catch(() => {});
        browser = await engine.launch({ headless: true, args });
      },
      () => console.log(saidAgain([`${place.drawn} in ${place.article} · ${name}`])),
    );

  /** Touch the word until its card is there (reading and English come first), then open the card's page. */
  async function openWord(page, { drawn, article, at }, beforeEntry) {
    await page.goto(`${origin}/?read=${encodeURIComponent(article)}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForFunction(() => document.body.dataset.ready === '1');
    const word = page.locator(`#reader .tok[data-index="${at}"]`);
    await word.waitFor();
    expect(await word.evaluate(wordWithoutReading), 'the word at this place').toBe(drawn);
    await word.evaluate((one) => one.scrollIntoView({ block: 'center', behavior: 'instant' }));
    for (let touch = 0; touch < 4 && !(await page.locator('#mini').count()); touch += 1) {
      const rung = await word.getAttribute('data-ladder-rung');
      await word.tap();
      // the word is at "stage" before its card stands: one more touch then would open the card's page
      await page.waitForFunction(
        ([index, was]) => {
          const now = document.querySelector(`#reader .tok[data-index="${index}"]`).dataset
            .ladderRung;
          return document.getElementById('mini') || (now !== was && now !== 'stage');
        },
        [at, rung ?? undefined],
      );
    }
    await beforeEntry?.(page);
    await page.locator('#mini .mini-word').click();
    await page.locator('#sheet .headword').first().waitFor();
  }
  const says = (page) => expect.poll(() => page.evaluate(factsOnThePage), { timeout: 20_000 });

  it.each(PLACES)(
    '$drawn "$meaning" in $article has its own kind, level and forms',
    (place) => lookAt(place, (page) => says(page).toEqual(place.says)),
    120_000,
  );

  it(
    'sees another word’s facts where they are lent: いる "to be" with the forms of 要る',
    () =>
      lookAt(
        TO_BE,
        (page) =>
          says(page).toMatchObject({
            kind: 'Godan verb',
            forms: expect.arrayContaining(['いります', 'いらない']),
          }),
        (context) =>
          context.route('**/modules/word-guide.mjs', (route) =>
            route.fulfill({
              contentType: MIME['.mjs'],
              body: GUIDE.replace(OWN_ROW, 'true'),
            }),
          ),
      ),
    120_000,
  );

  // Touched in the first seconds, before the dictionary has answered, a word's page waits and then is the page a later
  // touch opens: the word its sentence uses, never a list to choose from. Every place of every article is compared
  // without a browser (tools/example-identity.test.mjs).
  it('becomes the page of its own word when it was opened before the dictionary had answered: いる "to be needed"', async () => {
    let answers;
    slowLine = new Promise((done) => (answers = done));
    try {
      await lookAt(NEEDED, async (page) => {
        expect(await page.locator('#reader-choice').getAttribute('data-state')).toBe('pending');
        answers();
        await says(page).toEqual(NEEDED.says);
        expect(await page.locator('#reader-choice').count(), 'a list to choose from').toBe(0);
      });
    } finally {
      answers();
      slowLine = null;
    }
  }, 120_000);

  it('waits for 要る when the index has already named 居る', async () => {
    // The first touch asks for the details of all the entries read いる. Open the
    // page after the spelling has been matched but before 要る can answer.
    const { promise, resolve: release } = Promise.withResolvers();
    let held = false;
    try {
      await lookAt(
        NEEDED,
        async (page) => {
          expect(await page.locator('#reader-choice').getAttribute('data-state')).toBe('pending');
          expect(await page.evaluate(factsOnThePage)).toEqual({
            kind: null,
            level: null,
            forms: [],
          });
          release();
          await says(page).toEqual(NEEDED.says);
          expect(await page.locator('#sheet .word-lead').first().textContent()).toContain(
            NEEDED.meaning,
          );
          expect(await page.locator('#reader-choice').count()).toBe(0);
        },
        (context) =>
          context.route('**/dict-v2/09.json', async (route) => {
            held = true;
            await promise;
            await route.continue().catch(() => {});
          }),
        async (page) => {
          await expect.poll(() => held, { timeout: 20_000 }).toBe(true);
          await page.locator('#mini [data-sense-wait]').waitFor();
        },
      );
    } finally {
      release();
    }
  }, 120_000);

  it('corrects the same open page when the article senses recover after a failed load', async () => {
    const { promise, resolve: release } = Promise.withResolvers();
    let calls = 0;
    let recover = false;
    try {
      await lookAt(
        NEEDED,
        async (page) => {
          expect(await page.evaluate(factsOnThePage)).toEqual({
            kind: null,
            level: null,
            forms: [],
          });
          expect(await page.locator('#sheet .word-lead').count()).toBe(0);
          expect(await page.locator('#sheet-take').isEnabled()).toBe(true);
          expect(await page.locator('#sheet #reader-choice').count()).toBe(1);
          // A redraw can replace the waiting box before the entry arrives.
          // Keep the scroll range on the sheet through every intermediate paint.
          await page.addStyleTag({
            content: '#sheet::after { content: ""; display: block; min-height: 200vh; }',
          });
          const sheet = await page.locator('#sheet').elementHandle();
          const before = await sheet.evaluate((el) => {
            el.scrollTop = 80;
            return el.scrollTop;
          });
          expect(before).toBe(80);
          release();
          await says(page).toEqual(NEEDED.says);
          expect(await sheet.evaluate((el) => el === document.getElementById('sheet'))).toBe(true);
          expect(await page.locator('#sheet #reader-choice').count()).toBe(0);
          expect(await sheet.evaluate((el) => el.scrollTop)).toBe(before);
          expect(calls).toBeGreaterThan(2);
        },
        (context) =>
          context.route('**/data/articles/senses.json', async (route) => {
            // fetchData retries a transport error once. Keep the file unavailable
            // until the learner opens the waiting card.
            if (++calls === 1) return route.abort();
            if (!recover) return route.fulfill({ status: 503, body: '' });
            await promise;
            await route.continue().catch(() => {});
          }),
        async (page) => {
          await expect.poll(() => calls, { timeout: 20_000 }).toBeGreaterThanOrEqual(2);
          await page.locator('#mini .mini-gloss[data-sense-wait]').first().waitFor();
          recover = true;
        },
      );
    } finally {
      release();
    }
  }, 120_000);

  it('says nothing of a kind while the entry is on its way, then its own', async () => {
    let letGo;
    const arrives = new Promise((done) => (letGo = done));
    let held = 0;
    await lookAt(
      TO_BE,
      async (page) => {
        await page.waitForTimeout(1500);
        expect(held, 'files held back').toBeGreaterThan(0);
        expect(await page.evaluate(factsOnThePage)).toMatchObject({ kind: null, forms: [] });
        const before = await page.evaluate(linesInSight);
        letGo();
        await says(page).toEqual(TO_BE.says);
        await page.waitForTimeout(800);
        const after = new Map(
          (await page.evaluate(linesInSight)).map(({ key, top }) => [key, top]),
        );
        const moved = before.map(({ key, top }) => Math.abs((after.get(key) ?? top) - top));
        // how far the page may move while it fills is a question of its own; the number is only said here
        console.log(
          `${name}: the lines in sight moved by ${Math.round(Math.max(0, ...moved))} px at most`,
        );
      },
      (context) =>
        context.route(/\/dict-v2\/[0-9a-f]{2}\.json$/u, async (route) => {
          held += 1;
          await arrives;
          await route.continue().catch(() => {});
        }),
    ).finally(() => letGo());
  }, 120_000);
});
