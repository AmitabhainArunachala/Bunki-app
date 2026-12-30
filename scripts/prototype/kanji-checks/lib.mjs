/** The room the browser rows of the kanji scoreboard work in: one browser, the built site, and a fresh learner each time.
 *
 * Every page is a phone: 390 by 844, touch, English unless a row asks for Japanese. Every profile is empty and thrown
 * away, and a learner is invented for it: nothing here reads or writes a real record. */
/* global URL, document, innerHeight, innerWidth, localStorage, performance, requestAnimationFrame, window */
// The pages start on the one day every test starts on, so that a row says the same whatever today is. It has to be
// loaded before the browser is.
import '../../../tools/one-clock.mjs';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright-core');

export const PHONE = Object.freeze({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
});
/** Where the app keeps the learner's record, and the version it writes. */
export const STORE_KEY = 'kairo-corridor-v1';

/** Starts the site's own server and one browser for all rows. */
export async function startRoom({ site, shots = '' }) {
  if (!existsSync(join(site, 'index.html'))) throw new Error(`no built site in ${site}`);
  const { startStaticHost } = createRequire(import.meta.url)(
    '../../../prototypes/bunki-desktop/lib/static-host.cjs',
  );
  const host = await startStaticHost({ site: resolve(site), port: 0 });
  const origin = host.origin.replace(/\/?$/, '/');
  const browser = await chromium.launch().catch(async (error) => {
    await host.close?.(); // the server alone would keep the program running for ever
    throw error;
  });
  /** Keeps every error the page throws or prints from now on. */
  const watch = (page) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error.message || error).slice(0, 300)));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console: ${message.text().slice(0, 300)}`);
    });
    return errors;
  };

  /** Opens the app for one new learner.
   *  go      the address from its `?` on
   *  lang    'en' or 'ja': the language the app shows
   *  record  an invented learner's record, written before the app starts
   *  store   other storage names to set before the app starts, by name
   *  init    a function run in the page before the app, for a stand-in */
  async function open(own, { go = '', lang = 'en', record = null, store = {}, init = null } = {}) {
    const context = await browser.newContext({
      ...PHONE,
      locale: lang === 'ja' ? 'ja-JP' : 'en-US',
      timezoneId: 'Asia/Tokyo',
    });
    own.add(context);
    const kept = { ...store };
    if (record) kept[STORE_KEY] = JSON.stringify(record);
    await context.addInitScript((values) => {
      if (sessionStorageSeen()) return;
      for (const [name, value] of Object.entries(values)) localStorage.setItem(name, value);
      function sessionStorageSeen() {
        const seen = globalThis.sessionStorage.getItem('kanji-scoreboard-seeded');
        globalThis.sessionStorage.setItem('kanji-scoreboard-seeded', '1');
        return seen;
      }
    }, kept);
    if (init) await context.addInitScript(init);
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    const errors = watch(page);
    // the app takes its language from the address or from its own stored choice, never from the browser's
    const address = new URL(go, origin);
    if (lang === 'ja') address.searchParams.set('ui', 'ja');
    await page.goto(address.href, { waitUntil: 'load' });
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, {
      timeout: 60_000,
    });
    const press = (target) =>
      (typeof target === 'string' ? page.locator(target).first() : target).tap();
    return { page, context, errors, press };
  }

  /** Opens a page at the site's own address on which Bunki is not: only the given markup, for a new visitor. */
  async function bare(own, name, body, at = origin) {
    const context = await browser.newContext({
      ...PHONE,
      locale: 'en-US',
      timezoneId: 'Asia/Tokyo',
    });
    own.add(context);
    await context.route(`${at}${name}`, (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>A page without Bunki</title><link rel="icon" href="data:,"></head><body>${body}</body></html>`,
      }),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    const errors = watch(page);
    await page.goto(`${at}${name}`, { waitUntil: 'load' });
    return { page, context, errors };
  }

  return {
    origin,
    /** What a browser row gets beside the source helpers. `leave` closes every page the row has left open: a page that
     * nobody looks at any more goes on drawing, and takes its time from the rows after it. */
    for(id) {
      const own = new Set();
      return {
        site,
        origin,
        open: (options) => open(own, options),
        bare: (name, body, at) => bare(own, name, body, at),
        shot: async (page, name = '') => {
          if (shots) await page.screenshot({ path: join(shots, `${id}${name && `-${name}`}.png`) });
        },
        leave: () => Promise.allSettled([...own].map((context) => context.close())),
      };
    },
    async close() {
      await browser.close();
      await host.close?.();
    },
  };
}

/** The words a learner can see in one part of the screen, in reading order. */
export const seenText = (page, selector) =>
  page.locator(selector).first().innerText({ timeout: 10_000 });

/** The box of the first match in the window, or null when nothing of it can be seen. */
export async function boxOf(page, selector) {
  const target = page.locator(selector).first();
  return (await target.count()) && (await target.isVisible()) ? target.boundingBox() : null;
}

/** Whether two boxes share any area. */
export const overlap = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Whether something is really there to press: drawn, inside the window's width, and not under another element. A page
 * that still moves is given three seconds to come to rest. A page may also draw itself again in that time, as Learn does
 * when its counts arrive: what stands in the old one's place then is looked at, not the one that has left the page. */
export async function canBePressed(locator) {
  for (const until = Date.now() + 3000; ;) {
    const found = (await locator.count())
      ? await locator.evaluate(lookAt, until - Date.now())
      : 'gone';
    if (found !== 'gone') return found === 'free';
    if (Date.now() > until) return false;
    await locator.page().waitForTimeout(50);
  }
}

/** Runs in the page: 'free', 'covered' when it still is after so many milliseconds, or 'gone' from the page. */
async function lookAt(node, time) {
  const free = () => {
    node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const box = node.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return false;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    let top = node.ownerDocument.elementFromPoint(x, y);
    while (top?.shadowRoot && top.shadowRoot.elementFromPoint(x, y) !== top)
      top = top.shadowRoot.elementFromPoint(x, y);
    return !!top && (node === top || node.contains(top) || top.contains(node));
  };
  for (const until = performance.now() + time; ;) {
    if (!node.isConnected) return 'gone';
    if (free()) return 'free';
    if (performance.now() > until) return 'covered';
    await new Promise((next) => requestAnimationFrame(next));
  }
}

/** Waits until something is true in the page; says so instead of throwing when it does not come. */
export const comes = (page, test, arg = null, timeout = 8_000) =>
  page.waitForFunction(test, arg, { timeout }).then(
    () => true,
    () => false,
  );

/** The Wall stands open over the page: its root is marked open, covers the phone down to the tabs, and is
 * what a finger would meet. The first opening loads the Wall's data, and a slow machine takes its time for that. */
export const wallShows = (page, timeout = 30_000) =>
  comes(
    page,
    () => {
      const root = document.querySelector(':root[data-poster-open] #bunki-poster-root');
      const box = root?.getBoundingClientRect();
      if (!box || box.width < innerWidth * 0.9 || box.height < innerHeight * 0.8) return false;
      return [0.05, 0.5, 0.85].every((part) => {
        const top = document.elementFromPoint(innerWidth / 2, innerHeight * part);
        return !!top && root.contains(top);
      });
    },
    null,
    timeout,
  );

export const wallGone = (page, timeout = 8_000) =>
  comes(page, () => !document.querySelector(':root[data-poster-open]'), null, timeout);

/** Opens the Wall over the page that stands, and the panel of one kanji on it. */
export async function openWallAt(page, ch) {
  await page.waitForFunction(() => window.__BUNKI_POSTER__);
  await page.evaluate(() => window.__BUNKI_POSTER__.open());
  if (!(await wallShows(page))) throw new Error('the Wall did not open');
  // it draws itself again when its later files arrive, and may lay a panel away then
  await page.waitForLoadState('networkidle');
  const there = await comes(
    page,
    (one) => {
      const panel = document.querySelector('#bunki-poster-root [data-el="detail"]');
      if (panel?.getClientRects().length && panel.dataset.glyph === one) return true;
      window.__BUNKI_POSTER__.showDetail(one);
      return false;
    },
    ch,
    20_000,
  );
  if (!there) throw new Error(`the Wall opened no panel for ${ch}`);
}

/** Presses 筆 in the panel that stands on the Wall: the way from there into the quiet writing room. */
export const pressWallBrush = (page) =>
  page.locator('#bunki-poster-root [data-act="open-brush"]:visible').last().tap();

/** Leaves the Wall by its own way out, as a learner does. */
export async function leaveWall(page) {
  await page.locator('#bunki-poster-root [data-act="close"]').first().tap();
  if (!(await wallGone(page))) throw new Error('the Wall did not close by its own button');
}

/** Opens the app's menu from the screen that stands: the gate in a room's bar, or the first screen's own. */
export async function openMenu(page) {
  const gate = page.locator('.bar-gate:visible, #ginga-symbol:visible').first();
  await gate.tap();
  await page.locator('.nav-stations').first().waitFor({ state: 'visible', timeout: 10_000 });
}

/** Lays the menu away again without choosing anything. */
export async function closeMenu(page) {
  await page.keyboard.press('Escape');
  await page.locator('.nav-stations').first().waitFor({ state: 'hidden', timeout: 10_000 });
}

/** For `open({ go: '', init: realFirstScreen })`: the first screen a person gets, the sky, on a machine without a
 * graphics card. The app keeps an older first screen for a driven browser and for one that draws only in software. This
 * hides both facts and nothing else: the app then chooses for itself what it shows. */
export function realFirstScreen() {
  Object.defineProperty(window.Navigator.prototype, 'webdriver', { get: () => false });
  const canvas = window.HTMLCanvasElement.prototype;
  const getContext = canvas.getContext;
  canvas.getContext = function (kind, options) {
    return kind === 'webgl2'
      ? getContext.call(this, kind, { ...options, failIfMajorPerformanceCaveat: false })
      : getContext.call(this, kind, options);
  };
  const gl = window.WebGL2RenderingContext?.prototype;
  if (!gl) return;
  const getParameter = gl.getParameter;
  gl.getParameter = function (name) {
    const said = getParameter.call(this, name);
    // 0x9246 is the graphics card's name
    return name === 0x9246 || name === this.RENDERER ? 'check' : said;
  };
}

/** Waits until the sky stands and gives the name of the engine that draws it. */
export async function skyEngine(page) {
  const settled = await comes(
    page,
    () => ['mounted', 'gave-back', 'off'].includes(window.__bunkiSkyApp?.state),
    null,
    30_000,
  );
  const app = await page.evaluate(() => {
    const { state, engine, reason } = window.__bunkiSkyApp || {};
    return { state, engine, reason };
  });
  if (!settled || app.state !== 'mounted')
    throw new Error(`the real first screen did not come up: ${JSON.stringify(app)}`);
  return app.engine;
}

/** Starts today's review from the Review home. The page has to be open on `?room=tray`. */
export async function startReview(page) {
  await page.locator('#review-start').first().tap();
  await page.locator('#reveal').waitFor({ state: 'visible' });
}

/** Turns the card that stands and waits until its back is complete: the readings come in a moment later. */
export async function turnCard(page) {
  await page.locator('#reveal').tap();
  await page.locator('.grade.g-good').first().waitFor({ state: 'visible' });
  await page.waitForFunction(
    () => !document.querySelector('.review-face [data-kanji-readings="pending"]'),
    null,
    { timeout: 20_000 },
  );
}

/** Answers the turned card and waits for the front of the next one, or for the end of the sitting. */
export async function answerCard(page, grade = 'good') {
  await page.locator(`.grade.g-${grade}`).first().tap();
  await page.waitForFunction(
    () =>
      !document.querySelector('.grade') &&
      (document.querySelector('#reveal') || !document.querySelector('.review-face')),
    null,
    { timeout: 15_000 },
  );
}

/** The two lines of readings on a turned kanji card, as they are printed: [{ says, readings }]. */
export const readingLines = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.review-face p, .review-face div')]
      .filter((node) => node.getClientRects().length && !node.querySelector('p, div'))
      .map((node) => node.innerText.replace(/\s+/gu, ' ').trim())
      .map((text) => /^(On readings|Kun readings|音読み|訓読み)\s*[·・:：]?\s*(.*)$/u.exec(text))
      .filter(Boolean)
      .map(([, says, rest]) => ({
        says,
        readings: rest
          .split(/[·・、,]/u)
          .map((one) => one.replace(/[（(][^）)]*[）)]|[*＊]/gu, '').trim())
          .filter((one) => /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(one)),
      })),
  );

/** The rows on the screen that speak of waiting kanji, by their words in both languages. */
export const waitingKanjiRows = (page) =>
  page
    .locator('#app')
    .locator('button:visible, a:visible, [role="button"]:visible')
    .filter({ hasText: /kanji|漢字/iu })
    .filter({ hasText: /waiting|待/iu });

/** Goes to the Review home the way the menu leads there. */
export async function openReviewHome(page) {
  await openMenu(page);
  await page.locator('#nav-review').first().tap();
  if (!(await comes(page, () => document.body.dataset.view === 'tray', null, 15_000)))
    throw new Error('the Review home did not open');
  await page.locator('#review-start').first().waitFor({ state: 'visible' });
}

/** Starts the kanji-only sitting that exists today: Learn, Timed practice, "Kanji only", start. */
export async function startKanjiSitting(page) {
  await page.locator('.study-door').first().waitFor({ state: 'visible' });
  // the choices lie under a row of Learn that can be folded
  const fold = page.locator('[data-study-door="timed"][aria-expanded="false"]');
  if (await fold.count()) await fold.first().tap();
  await page
    .locator('.focus-mode')
    .filter({ hasText: /kanji|漢字/iu })
    .first()
    .tap();
  await page.locator('.focus-start').first().tap();
  await page.locator('#reveal').waitFor({ state: 'visible' });
}

/** Turns and answers up to `count` cards of a sitting and gives what stood on their fronts, in order. */
export async function answerCards(page, count, gradeOf = () => 'good') {
  const fronts = [];
  while (fronts.length < count && (await page.locator('#reveal').count())) {
    fronts.push((await page.locator('.review-front').first().innerText()).trim());
    await turnCard(page);
    await answerCard(page, gradeOf(fronts.length - 1));
  }
  return fronts;
}
