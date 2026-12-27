/* global document, window, process, innerWidth, innerHeight, URL, NodeFilter */
// No floating button over another button. Three buttons float over the page: Notes, Look and the report sign. Two
// places were found on the build of 2026-12-27 where one of them took another button's tap:
//   - a word's page on a phone, the word kept in a list: Save printed the whole of "図書館で出会った言葉 ✓", the head let
//     every control be as wide as its words, and Save ran under Notes and the report sign. A tap on Save opened Notes;
//   - the page of one's own texts on a phone: it has the stations and no head. The old sheets kept the report sign a
//     slot at the end of the stations; the stations now take the whole width, and the sign lay on Me.
// Save is now the one control of the head that gives way, and the report sign stands above the stations on every
// page that has them and no head. This walks the pages at the widths of a phone, a tablet and a Mac and asks, at each
// point of each button, whether a floating button takes the tap the button would have had without it.
// On a phone a word's page keeps Notes and the report sign where the article it was opened from has them: Notes at
// the head's end, the sign at the end of the path's line.
// A third place was found on the same build: a card of one's own texts has a bar of its own above the stations, and
// just above the stations the sign lay over the end of Show answer. It stands in that bar's first line, at its end.
import { Buffer } from 'node:buffer';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { enrichmentFixture, fixture } from '../prototypes/corridor/tools/personal-fixture.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const BROWSERS = !!process.env.CI || !!process.env.BUNKI_BROWSER;

describe('the rules that keep the floating buttons clear', () => {
  const css = readFileSync(join(CORRIDOR, 'bars.css'), 'utf8');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map(([, selector, body]) => ({
    selector: selector.replace(/\/\*[\s\S]*?\*\//gu, '').trim(),
    body,
  }));

  it('Save is the control of the head that gives way: it may be narrower than its words, and what is over is cut', () => {
    const save = rules.filter(({ selector }) => selector === '& > :is(#chrome-keep, #sheet-take)');
    const body = save.map((rule) => rule.body).join(' ');
    expect(body).toMatch(/flex-shrink:\s*1\s*!important/u);
    expect(body).toMatch(/overflow:\s*hidden\s*!important/u);
  });

  it('the report sign stands above the stations on every page that has them and no head, not on the first screen alone', () => {
    const above = rules.filter(
      ({ selector, body }) =>
        selector.endsWith('> #bunki-reports-root > .br-rail') &&
        selector.includes('.has-primary-tabs') &&
        /--primary-tabs-height/u.test(body),
    );
    expect(above.length).toBe(1);
    expect(above[0].selector).toContain(":not(:has(#app > .chrome[data-bar='room']))");
  });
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
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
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
beforeAll(async () => {
  if (BROWSERS) ({ server, origin } = await startSite());
}, 120_000);
afterAll(async () => {
  await new Promise((done) => (server ? server.close(done) : done()));
});

/**
 * Where a floating button takes a button's tap. A point of a button counts when the floating button is what a tap
 * there reaches, and the button itself would have been reached with the three out of the way: so a button under the
 * head, under a word's page or scrolled out of sight is not counted, only one a reader could otherwise press.
 */
function takenTaps() {
  const shown = (n) =>
    n.getClientRects().length > 0 &&
    n.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const floats = [
    ...document.querySelectorAll('#prototype-open, #bunki-look-seal, #bunki-report-bug'),
  ].filter(shown);
  // a floating button and what carries it over the page, up to the body: a tap its carrier catches is lost as well
  const carried = new Map(
    floats.map((f) => {
      const chain = [];
      for (let n = f; n && n !== document.body; n = n.parentElement) chain.push(n);
      return [f, chain];
    }),
  );
  const name = (n) =>
    n.id
      ? `#${n.id}`
      : (n.getAttribute('aria-label') || n.textContent || n.className || n.tagName)
          .trim()
          .replace(/\s+/gu, ' ')
          .slice(0, 28);
  const controls = [
    ...document.querySelectorAll(
      'button, a[href], [role="button"], [role="tab"], [role="link"], input, select, textarea, summary',
    ),
  ].filter((n) => shown(n) && !floats.some((f) => f === n || f.contains(n) || n.contains(f)));
  const COLUMNS = 9;
  const ROWS = 5;
  const asked = [];
  for (const control of controls) {
    const r = control.getBoundingClientRect();
    const near = floats.filter((f) => {
      const b = f.getBoundingClientRect();
      return (
        Math.min(r.right, b.right) - Math.max(r.left, b.left) >= 1 &&
        Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) >= 1
      );
    });
    if (!near.length || r.width < 4 || r.height < 4) continue;
    for (let row = 0; row < ROWS; row += 1) {
      for (let column = 0; column < COLUMNS; column += 1) {
        const x = r.left + 1 + ((r.width - 2) * column) / (COLUMNS - 1);
        const y = r.top + 1 + ((r.height - 2) * row) / (ROWS - 1);
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const hit = document.elementFromPoint(x, y);
        const float = hit && near.find((f) => f.contains(hit) || carried.get(f).includes(hit));
        if (float) {
          asked.push({
            control,
            float,
            x,
            y,
            middle: row === (ROWS - 1) / 2 && column === (COLUMNS - 1) / 2,
          });
        }
      }
    }
  }
  // the three out of the way: what would the tap have reached?
  const lifted = [...new Set([...carried.values()].flat())];
  const before = lifted.map((n) => [
    n.style.getPropertyValue('pointer-events'),
    n.style.getPropertyPriority('pointer-events'),
  ]);
  for (const n of lifted) n.style.setProperty('pointer-events', 'none', 'important');
  const found = new Map();
  for (const { control, float, x, y, middle } of asked) {
    const under = document.elementFromPoint(x, y);
    if (!under || !control.contains(under)) continue;
    const key = `${name(float)} over ${name(control)}`;
    const entry = found.get(key) || {
      float: name(float),
      control: name(control),
      // the head, a word page's bar, the stations and a card's own bar stand still: no scrolling frees a button there
      fixed: !!control.closest('#app > .chrome, #sheet > .sheet-bar, #primary-tabs, .pc-controls'),
      // the path under the head scrolls sideways and keeps room at its end for the report sign
      path: !!control.closest('.scale-thread'),
      points: 0,
      middle: false,
    };
    entry.points += 1;
    entry.middle ||= middle;
    found.set(key, entry);
  }
  lifted.forEach((n, index) => {
    if (before[index][0]) n.style.setProperty('pointer-events', ...before[index]);
    else n.style.removeProperty('pointer-events');
  });
  return [...found.values()];
}

/** Scroll what scrolls on this page to its start or to its end. */
function scrollPage(toEnd) {
  const scrollers = [
    document.scrollingElement,
    ...document.querySelectorAll('#sheet, #app, #app > main, #stroke-page'),
  ].filter((n) => n && n.scrollHeight - n.clientHeight > 1);
  for (const n of scrollers) n.scrollTop = toEnd ? n.scrollHeight : 0;
}

/** The report sign against the bar of a card of one's own texts: what of the bar it lies over, and where it stands. */
function signInCardBar() {
  const box = (n) => n.getBoundingClientRect();
  const over = (a, b) =>
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const sign = document.querySelector('#bunki-report-bug');
  const bar = document.querySelector('#app .pc-controls');
  const line = bar.querySelector(':scope > .pc-dock-label');
  const s = box(sign);
  const controls = [...bar.querySelectorAll('button')];
  // the words the line prints, each run of them where it stands
  const words = [];
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (!text.textContent.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(text);
    words.push(...[...range.getClientRects()].filter((r) => r.width && r.height));
  }
  const middle = s.top + s.height / 2;
  const at = document.elementFromPoint(s.left + s.width / 2, middle);
  // the bar as high as it would be with no room kept for the sign
  const high = box(bar).height;
  line.style.setProperty('padding-right', '0', 'important');
  const bare = box(bar).height;
  line.style.removeProperty('padding-right');
  return {
    controls: controls.length,
    covered: controls
      .filter((control) => over(s, box(control)) > 0)
      .map((control) => control.textContent.trim().slice(0, 24)),
    wordsUnder: words.filter((r) => over(s, r) > 0).length,
    stations: over(s, box(document.querySelector('#primary-tabs'))),
    size: [Math.round(s.width), Math.round(s.height)],
    pressed: !!at && sign.contains(at),
    inFirstLine: middle >= box(line).top && middle <= box(line).bottom,
    inBar: s.left >= box(bar).left && s.right <= box(bar).right,
    tallerForIt: Math.round(high - bare),
  };
}

const LIST = '図書館で出会った言葉';
const WORD = '?read=bunki-essay-n1-city&word=%E8%81%B7%E6%A5%AD';
const ready = () => document.body.dataset.ready === '1' || !!document.documentElement.dataset.room;

// each page: its name, and how to get there
const PAGES = [
  ['first screen', async (page) => page.goto(`${origin}/?sky=1&ui=bi`)],
  ['today', async (page) => page.goto(`${origin}/?room=tray&ui=bi`)],
  ['shelf', async (page) => page.goto(`${origin}/?room=shelf&ui=bi`)],
  ['learn', async (page) => page.goto(`${origin}/?room=dojo&ui=bi`)],
  ['me', async (page) => page.goto(`${origin}/?room=me&ui=bi`)],
  ['an article', async (page) => page.goto(`${origin}/?read=bunki-essay-n1-city&ui=bi`)],
  [
    'a word kept in a list',
    async (page) => {
      await page.goto(`${origin}/${WORD}&ui=bi`);
      await page.locator('#sheet-take .save-place-label', { hasText: LIST }).waitFor();
    },
  ],
  [
    'a word kept in a list, 日本語',
    async (page) => {
      await page.goto(`${origin}/${WORD}&ui=ja`);
      await page.locator('#sheet-take .save-place-label', { hasText: LIST }).waitFor();
    },
  ],
  ['a kanji', async (page) => page.goto(`${origin}/?kanji=%E7%94%9F&ui=bi`)],
  ['a deck’s front page', async (page) => page.goto(`${origin}/?deck=n2&ui=bi`)],
  [
    'one’s own texts',
    async (page) => {
      await page.goto(`${origin}/?room=dojo&ui=bi`);
      await page.waitForFunction(ready);
      await page.locator('[data-deck="personal"]').first().click();
      await page.locator('.pc-file').waitFor({ state: 'attached' });
    },
  ],
];

const DEVICES = [
  [
    'a phone',
    { hasTouch: true },
    [
      [320, 568],
      [375, 667],
      [390, 844],
      [430, 932],
    ],
  ],
  [
    'a tablet and a Mac',
    {},
    [
      [820, 1180],
      [1180, 820],
      [1440, 900],
      [1728, 1000],
    ],
  ],
];

// one walk is long for one case: the rooms and an article in the first, the pages that stand over them in the second
const HALF = PAGES.findIndex(([name]) => name === 'a word kept in a list');
const WALKS = DEVICES.flatMap(([device, options, sizes]) => [
  [device, 'the rooms and an article', options, sizes, PAGES.slice(0, HALF)],
  [device, 'a word, a kanji, a deck and one’s own texts', options, sizes, PAGES.slice(HALF)],
]);
// The one failure that says nothing about the app: the browser itself gives up while a page is being opened.
const BROWSER_GAVE_UP = /WebKit encountered an internal error/u;

describe.skipIf(!BROWSERS).each([
  ['chromium', chromium],
  ['webkit', webkit],
])('no floating button takes another button’s tap · %s', (engineName, engine) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({
      headless: true,
      args: engineName === 'chromium' ? ['--mute-audio'] : [],
    });
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
  });

  it.each(WALKS)(
    'on %s, %s, at every width',
    async (_device, _part, options, sizes, pages) => {
      const [width, height] = sizes[0];
      let context;
      let page;
      /** A reader's seat: a fresh context in which a word is kept in a list with a long name, the way a reader does
       * it: Save, then its menu, New list… (pressed in the page, so the state is reached even where a floating
       * button lies over Save). */
      const seat = async () => {
        context = await browser.newContext({
          viewport: { width, height },
          serviceWorkers: 'block',
          ...options,
        });
        // silent: nothing is spoken while the pages are walked
        await context.route('**/v1/audio/**', (route) =>
          route.request().method() === 'POST' ? route.abort() : route.continue(),
        );
        await context.addInitScript(() => {
          window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
        });
        page = await context.newPage();
        page.setDefaultTimeout(30_000);
        const press = () => page.evaluate(() => document.querySelector('#sheet-take').click());
        await page.goto(`${origin}/${WORD}&ui=bi`);
        await page.waitForFunction(ready);
        await page.locator('#sheet-take').waitFor();
        await page.waitForTimeout(600);
        await press();
        await page.waitForTimeout(1200);
        if (!(await page.locator('#vocabulary-list-popover.is-drawer').count())) await press();
        await page.locator('#vocabulary-list-popover.is-drawer #vocabulary-list-new').click();
        await page.locator('#vocabulary-list-popover #vocabulary-list-name').fill(LIST);
        await page.locator('#vocabulary-list-popover #vocabulary-list-create').click();
        await page.waitForTimeout(1200);
      };
      /** Opens something. If the browser itself gives up on the way, the same is opened once more from a fresh
       * seat, and only once in a walk; a second time, and every other failure, is the walk's failure. */
      let freshSeats = 0;
      const opened = async (open) => {
        try {
          await open();
        } catch (error) {
          if (!BROWSER_GAVE_UP.test(String(error?.message)) || freshSeats > 0) throw error;
          freshSeats += 1;
          await context?.close().catch(() => {});
          await seat();
          if (open !== seat) await open();
        }
      };
      try {
        await opened(seat);

        const faults = [];
        const look = async (where) => {
          for (const end of [false, true]) {
            await page.evaluate(scrollPage, end);
            await page.waitForTimeout(120);
            for (const taken of await page.evaluate(takenTaps)) {
              // a button of the page can be scrolled clear of a floating one; its middle may not be taken where the
              // page begins or ends. A button that stands still may not be touched at all.
              const fault = taken.fixed ? true : !taken.path && taken.middle;
              if (!fault) continue;
              faults.push(
                `${where}${end ? ', scrolled to the end' : ''}: ${taken.float} takes the tap of ${taken.control}` +
                  ` (${taken.points} of 45 points${taken.middle ? ', its middle among them' : ''})`,
              );
            }
          }
          await page.evaluate(scrollPage, false);
        };

        for (const [pageName, go] of pages) {
          await opened(async () => {
            await page.setViewportSize({ width, height });
            await go(page);
          });
          await page.waitForFunction(ready);
          await page.waitForTimeout(700);
          for (const [w, h] of sizes) {
            await page.setViewportSize({ width: w, height: h });
            await page.waitForTimeout(350);
            await look(`${pageName} at ${w}`);
            if (pageName.startsWith('a word kept in a list')) {
              // however Save is cut, its words are one line to whoever reads them from the page
              const said = await page.evaluate(() =>
                document.querySelector('#sheet-take').innerText.trim(),
              );
              if (/\n/u.test(said)) {
                faults.push(
                  `${pageName} at ${w}: Save’s words are read in ${said.split('\n').length} lines`,
                );
              }
            }
            if (pageName !== 'an article') continue;
            // whatever the app writes into the room's Save, it stays clear: a long place, as after a word is kept
            const written = await page.evaluate((place) => {
              const keep = document.querySelector('#chrome-keep');
              const verb = keep?.querySelector('.save-bar-verb');
              if (!verb) return false;
              verb.textContent = `${place} ✓`;
              keep.setAttribute('aria-pressed', 'true');
              return true;
            }, LIST);
            expect(written, 'the article’s head has its Save').toBe(true);
            await look(`${pageName} at ${w}, a long place written into Save`);
          }
        }
        expect(faults).toEqual([]);
      } finally {
        await context?.close().catch(() => {});
      }
    },
    300_000,
  );

  it('on a phone, Notes and the report sign stand on a word’s page where they stand on the article it was opened from', async () => {
    const sizes = DEVICES[0][2];
    const [width, height] = sizes[0];
    const context = await browser.newContext({
      viewport: { width, height },
      serviceWorkers: 'block',
      hasTouch: true,
    });
    await context.route('**/v1/audio/**', (route) =>
      route.request().method() === 'POST' ? route.abort() : route.continue(),
    );
    await context.addInitScript(() => {
      window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    const places = async () => {
      const at = {};
      for (const [w, h] of sizes) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(350);
        at[w] = await page.evaluate(() => {
          const box = (selector) => {
            const r = document.querySelector(selector).getBoundingClientRect();
            return [r.left, r.top, r.width, r.height].map(Math.round);
          };
          return { notes: box('#prototype-open'), sign: box('#bunki-report-bug') };
        });
      }
      return at;
    };
    try {
      await page.goto(`${origin}/?read=bunki-essay-n1-city&ui=bi`);
      await page.waitForFunction(ready);
      await page.locator('#chrome-keep').waitFor();
      await page.waitForTimeout(700);
      const onArticle = await places();
      await page.setViewportSize({ width, height });
      await page.goto(`${origin}/${WORD}&ui=bi`);
      await page.waitForFunction(ready);
      await page.locator('#sheet-take').waitFor();
      await page.waitForTimeout(700);
      const onWord = await places();
      expect(onWord).toEqual(onArticle);
      for (const [w] of sizes) {
        const [left, top, wide] = onWord[w].sign;
        // the sign is whole on the screen; under 430 it closes the path's line, under the head's 44
        expect(left + wide, `the sign's right edge at ${w}`).toBeLessThanOrEqual(w);
        if (w < 430) expect(top, `the sign's top at ${w}`).toBeGreaterThanOrEqual(44);
      }
    } finally {
      await context.close();
    }
  }, 180_000);

  it('on a phone, while Save’s menu hangs under the head, the report sign steps down with the path’s line', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: 'block',
      hasTouch: true,
    });
    await context.route('**/v1/audio/**', (route) =>
      route.request().method() === 'POST' ? route.abort() : route.continue(),
    );
    await context.addInitScript(() => {
      window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    /** Top and bottom of the sign, of the path's line of the page on top, and of Save's menu if it hangs there. */
    const stands = () =>
      page.evaluate(() => {
        const ends = (n) => {
          const r = n.getBoundingClientRect();
          return [Math.round(r.top), Math.round(r.bottom)];
        };
        const line =
          document.querySelector('#sheet > .scale-thread:not([hidden])') ||
          document.querySelector('#app > .scale-thread');
        const menu = document.querySelector('#vocabulary-list-popover.is-drawer');
        return {
          sign: ends(document.querySelector('#bunki-report-bug')),
          line: ends(line),
          menu: menu ? ends(menu) : null,
        };
      });
    try {
      for (const [what, address, save] of [
        ['an article', '?read=bunki-essay-n1-city&ui=bi', '#chrome-keep'],
        ['a word’s page', `${WORD}&ui=bi`, '#sheet-take'],
      ]) {
        for (const width of [320, 390]) {
          await page.setViewportSize({ width, height: 844 });
          await page.goto(`${origin}/${address}`);
          await page.waitForFunction(ready);
          await page.locator(save).waitFor();
          await page.waitForTimeout(700);
          const where = `${what} at ${width}`;
          const closed = await stands();
          expect(closed.menu, `${where}: no menu yet`).toBe(null);
          // the sign stands on the path's line
          expect(closed.sign[0], `${where}: the sign on its line`).toBeGreaterThanOrEqual(
            closed.line[0] - 1,
          );
          expect(closed.sign[1], `${where}: the sign on its line`).toBeLessThanOrEqual(
            closed.line[1] + 1,
          );

          // pressed in the page, as a reader's finger would: the first press keeps, and where that opens no menu the
          // second does
          const press = () => page.evaluate((s) => document.querySelector(s).click(), save);
          await press();
          await page.waitForTimeout(1200);
          if (!(await page.locator('#vocabulary-list-popover.is-drawer').count())) await press();
          await page.locator('#vocabulary-list-popover.is-drawer').waitFor();
          await page.waitForTimeout(600);
          const open = await stands();
          expect(open.menu[1] - open.menu[0], `${where}: the menu hangs there`).toBeGreaterThan(40);
          // the line has stepped down under the menu, the sign has gone with it, and it lies over nothing of the menu
          expect(open.line[0], `${where}: the line under the menu`).toBeGreaterThanOrEqual(
            open.menu[1] - 1,
          );
          expect(open.sign[0] - open.line[0], `${where}: the sign on its line`).toBe(
            closed.sign[0] - closed.line[0],
          );
          expect(open.sign[0], `${where}: the sign under the menu`).toBeGreaterThanOrEqual(
            open.menu[1] - 1,
          );
        }
      }
    } finally {
      await context.close();
    }
  }, 180_000);

  it.each([
    ['English', 'en'],
    ['日本語', 'ja'],
    ['both languages', 'bi'],
  ])(
    'on a card of one’s own texts the report sign stands in the first line of the card’s bar, clear of Show answer and of the four grades, in %s',
    async (_language, lang) => {
      const sizes = [
        [320, 568],
        [390, 844],
        [820, 1180],
        [1440, 900],
      ];
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        serviceWorkers: 'block',
      });
      await context.route('**/v1/audio/**', (route) =>
        route.request().method() === 'POST' ? route.abort() : route.continue(),
      );
      await context.addInitScript(() => {
        window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
      });
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      try {
        // a made-up collection, brought as the file a reader would bring
        const texts = await fixture();
        await page.goto(`${origin}/?entry=shelf&ui=${lang}&deck=personal`);
        await page
          .locator('body[data-view="personaldeck"] .pc-file')
          .waitFor({ state: 'attached' });
        await page.locator('.pc-file').setInputFiles({
          name: 'own-texts.json',
          mimeType: 'application/json',
          buffer: Buffer.from(
            JSON.stringify({ ...texts, enrichment: await enrichmentFixture(texts) }),
          ),
        });
        await page.locator('[data-action="confirm-import"]').click();
        await page.locator('[data-card]').waitFor();

        const look = async (what, controls) => {
          for (const [width, height] of sizes) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(350);
            expect(await page.evaluate(signInCardBar), `${what} at ${width}`).toEqual({
              controls,
              covered: [],
              wordsUnder: 0,
              stations: 0,
              size: [44, 44],
              pressed: true,
              inFirstLine: true,
              inBar: true,
              tallerForIt: 0,
            });
            // and no floating button, Notes among them, takes a tap of the bar or of the stations
            expect(
              (await page.evaluate(takenTaps)).filter((taken) => taken.fixed),
              `${what} at ${width}`,
            ).toEqual([]);
          }
          await page.setViewportSize({ width: 390, height: 844 });
        };
        await look('before the answer', 1);
        await page.locator('.pc-controls [data-action="reveal"]').click();
        await page.locator('.pc-controls [data-grade]').first().waitFor();
        await look('the four grades', 4);
      } finally {
        await context.close();
      }
    },
    180_000,
  );
});
