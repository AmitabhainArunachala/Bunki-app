/* global document, getComputedStyle, MutationObserver, NodeFilter, performance, setTimeout, window */
/** The word page and the kanji page as a reader meets them, in the running app (John, 2026-12-16: pages that looked broken
 * although their tests passed).
 *   1  the tag that leads back out never lies over the page's words or controls, at five widths, and still leads out;
 *   2  the word page asks how well you know the word once, and the one answer is kept in both records;
 *   3  nothing on either page is written in the words of the people who build it;
 *   4  the kanji page draws its character once, and stands in one order: brush, readings, meaning, parts, words;
 *   5  the character at rest is one hand's work: no stroke breaks across, and the living brush's own texture is as it was;
 *   6  the writing room ends on that same character, in the same place and look, and writes again at a touch;
 *   7  a tapped word is its own: in the app as the production builder assembles it, on a word page with its examples, a
 *      kanji page and an article, at 1728 and 390, the centre of every glyph of a word lands on that word and no other. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import { resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CORRIDOR = join(REPO, 'prototypes/corridor');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function startCorridorServer() {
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

let server, origin, browser;
beforeAll(async () => {
  ({ server, origin } = await startCorridorServer());
  browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
}, 60000);
afterAll(async () => {
  await browser?.close();
  await new Promise((done) => server?.close(done));
});

/** Runs `use` on the named page, opened on a clean record (from the source, or from another server named by `base`). */
async function onPage(
  {
    kind,
    id,
    width = 1440,
    height = 900,
    lang = 'bi',
    look = '',
    base = origin,
    slipCount = false,
    slipLate = 0,
  },
  use,
) {
  const context = await browser.newContext({
    viewport: { width, height },
    ...(base === origin ? {} : { serviceWorkers: 'block' }),
  });
  const errors = [];
  try {
    // tests are silent: no voice request leaves the page
    await context.route('**/v1/audio/**', (route) =>
      route.request().method() === 'POST' ? route.abort() : route.continue(),
    );
    await context.addInitScript(
      ([lang, look]) => {
        if (!window.location.origin.startsWith('http')) return;
        window.localStorage.setItem('kairo-ui-lang', lang);
        if (look) window.localStorage.setItem('kairo-theme', look);
        window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
      },
      [lang, look],
    );
    if (slipCount) await context.addInitScript(countSlips, slipLate);
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(`${base}/index.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => !!window.__BUNKI_OPEN_ENTRY && !!window.__BUNKI_STUDY_BRIDGE__,
    );
    const open = async () => {
      await page.waitForFunction(
        ([kind, id]) => window.__BUNKI_OPEN_ENTRY.has(kind, id),
        [kind, id],
      );
      await page.evaluate(([kind, id]) => window.__BUNKI_OPEN_ENTRY.open(kind, id), [kind, id]);
      await page.waitForSelector(
        kind === 'word'
          ? '#sheet:has(> h2.headword) [data-word-sheet-footer="true"]'
          : `#sheet [data-canonical-kanji-sheet="${id}"] #kanji-books`,
      );
      if (kind === 'word') await page.waitForSelector('#sheet .dictionary-senses');
      await page.waitForSelector('#sheet > .scale-thread');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => !document.querySelector('.cut-word'));
    };
    await open();
    const value = await use(page, open);
    expect(errors).toEqual([]);
    return value;
  } finally {
    await context.close();
  }
}

/** Runs in the page from its first line: every start of the slip's drop (fresh when it starts at its top, a fall carried
 * on when it starts partway), every fall a learner sees begin, every slip mounted on the sheet or in the room, and every
 * refresh that rebuilds the word page around its slip (its headword composed again). A fall begins with a fresh start,
 * or with a carried one while no fall is under way: on a slow machine the first slip can be replaced before its own
 * start is told, and the fall is then seen from the slip that carries it on. With `late`, the first falling slip in the
 * room holds the page that long once it is mounted, as a slow machine does before its first frame. */
function countSlips(late = 0) {
  const slip = (window.__slips = {
    falls: { sheet: 0, room: 0 },
    drops: { sheet: 0, room: 0 },
    carried: 0,
    mounts: { sheet: 0, room: 0 },
    refreshes: 0,
  });
  const falling = { sheet: false, room: false };
  const place = (node) => (node.parentElement?.id === 'sheet' ? 'sheet' : 'room');
  document.addEventListener(
    'animationstart',
    (event) => {
      if (event.animationName !== 'desk-slip-drop') return;
      const where = place(event.target),
        fresh = event.elapsedTime === 0;
      if (fresh) slip.drops[where] += 1;
      else slip.carried += 1;
      if (fresh || !falling[where]) slip.falls[where] += 1;
      falling[where] = true;
    },
    true,
  );
  document.addEventListener(
    'animationend',
    (event) => {
      if (event.animationName === 'desk-slip-drop') falling[place(event.target)] = false;
    },
    true,
  );
  new MutationObserver((rows) => {
    for (const row of rows)
      for (const node of row.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.classList.contains('scale-thread')) {
          slip.mounts[row.target.id === 'sheet' ? 'sheet' : 'room'] += 1;
          if (late && row.target.id === 'app' && node.hasAttribute('data-slip-arrives')) {
            const until = performance.now() + late;
            late = 0;
            while (performance.now() < until);
          }
        } else if (row.target.id === 'sheet' && node.matches('h2.headword')) slip.refreshes += 1;
      }
  }).observe(document, { childList: true, subtree: true });
}

/** Runs in the page: what of the sheet's own words and controls the tag lies over. */
function underTag() {
  const sheet = document.getElementById('sheet');
  const tag = sheet.querySelector(':scope > .scale-thread');
  const t = tag.getBoundingClientRect();
  const apart = (n) => n.closest('.scale-thread, .sheet-bar, nav[data-drift-chrome]');
  const hits = (r) =>
    r.width > 1 &&
    r.height > 1 &&
    r.left < t.right - 1 &&
    r.right > t.left + 1 &&
    r.top < t.bottom - 1 &&
    r.bottom > t.top + 1;
  const found = [];
  const walk = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    if (!node.nodeValue.trim() || apart(node.parentElement)) continue;
    if (getComputedStyle(node.parentElement).visibility === 'hidden') continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    if ([...range.getClientRects()].some(hits)) found.push(node.nodeValue.trim().slice(0, 20));
  }
  for (const control of sheet.querySelectorAll('button, a[href], summary, input')) {
    if (!apart(control) && hits(control.getBoundingClientRect()))
      found.push(`<${control.id || control.className || control.tagName}>`);
  }
  return { found, upright: t.height > t.width, left: t.left, right: t.right };
}

/** Runs in the page: Home in the page's bar, the way out under 1520 px: its size, whether a hand at its middle reaches
 * it, and every other control or word of the page its box lies over. */
function homeDoor() {
  const home = document.querySelector('#sheet > .sheet-bar > .bar-home');
  if (!home?.getClientRects().length) return { found: false };
  const h = home.getBoundingClientRect();
  const meets = (r) =>
    r.width > 1 &&
    r.height > 1 &&
    r.left < h.right - 1 &&
    r.right > h.left + 1 &&
    r.top < h.bottom - 1 &&
    r.bottom > h.top + 1;
  const at = document.elementFromPoint(h.left + h.width / 2, h.top + h.height / 2);
  const over = [...document.querySelectorAll('button, a[href], [role=button], input, summary')]
    .filter(
      (n) =>
        n !== home && !home.contains(n) && !n.closest('[inert], [hidden], [aria-hidden="true"]'),
    )
    .filter((n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
    .filter((n) => meets(n.getBoundingClientRect()))
    .map((n) => n.id || n.className || n.tagName);
  return {
    found: true,
    size: h.width >= 44 && h.height >= 44,
    inView: h.left >= 0 && h.top >= 0 && h.right <= window.innerWidth,
    reached: !!at && home.contains(at),
    over,
  };
}

/** The way out of a page. At 1520 px and wider it is 宙 on the cord beside the column. Under 1520 the cord is the
 * bar's second line and Home in the bar above is that same door (bars.css; the owner's yes of 2026-12-27): there 宙
 * waits in the line at no width, and a keyboard that reaches it prints it. */
describe('the tag that leads back out', () => {
  for (const [kind, id] of [
    ['word', '会う'],
    ['kanji', '傾'],
  ]) {
    it.each([320, 390, 1024, 1440, 1728])(
      `lies over no word and no control of ${id} at %i px, and leads out`,
      async (width) => {
        await onPage({ kind, id, width, height: width < 600 ? 844 : 1050 }, async (page) => {
          const rest = await page.evaluate(underTag);
          expect(rest.found).toEqual([]);
          // beside the column the tag stays put while the page moves under it; above the column it is the page's second
          // bar, and what scrolls passes behind it as behind any bar
          if (rest.upright) {
            for (const part of [0.5, 1]) {
              await page.evaluate((part) => {
                const sheet = document.getElementById('sheet');
                sheet.scrollTop = part * sheet.scrollHeight;
              }, part);
              expect((await page.evaluate(underTag)).found).toEqual([]);
            }
            expect(rest.left).toBeGreaterThanOrEqual(0);
          }
          expect(rest.upright).toBe(width >= 1520);
          if (width >= 1520) {
            // pressed at its own middle, as a hand presses it
            await page.locator('#sheet > .scale-thread [data-scale-out]').click();
          } else {
            // Home in the page's bar: 44 by 44 at least, over no other control, and a hand at its middle reaches it
            expect(await page.evaluate(homeDoor)).toEqual({
              found: true,
              size: true,
              inView: true,
              reached: true,
              over: [],
            });
            await page.locator('#sheet > .sheet-bar > .bar-home').click();
          }
          await page.waitForFunction(() => !document.getElementById('sheet'));
        });
      },
      60000,
    );
  }

  it.each([390, 1024])(
    'at %i px 宙 waits in the line at no width, and a keyboard that reaches it prints it and leads out',
    async (width) => {
      await onPage(
        { kind: 'word', id: '会う', width, height: width < 600 ? 844 : 1050 },
        async (page) => {
          const door = () =>
            page.evaluate(() => {
              const out = document.querySelector('#sheet > .scale-thread [data-scale-out]');
              if (!out) return null;
              const box = out.getBoundingClientRect();
              const caption = out.querySelector(':scope > .seal-caption')?.getBoundingClientRect();
              return {
                width: Math.round(box.width),
                focused: document.activeElement === out,
                // its sign and its name are both inside its box, and its box is inside the window
                printed:
                  !!caption &&
                  caption.width > 2 &&
                  caption.left >= box.left &&
                  caption.right <= box.right + 0.5 &&
                  box.left >= 0 &&
                  box.right <= window.innerWidth,
              };
            });
          expect(await door()).toEqual({ width: 0, focused: false, printed: false });
          // by the keyboard alone, from the bar's first control
          await page.locator('#sheet > .sheet-bar > [data-bar-back]').focus();
          for (let press = 0; press < 30 && !(await door()).focused; press += 1)
            await page.keyboard.press('Tab');
          const reached = await door();
          expect(reached).toMatchObject({ focused: true, printed: true });
          expect(reached.width).toBeGreaterThanOrEqual(44);
          await page.keyboard.press('Enter');
          await page.waitForFunction(() => !document.getElementById('sheet'));
        },
      );
    },
    60000,
  );
});

/** Runs in the page: each seal there is, its caption, its accessible name, and any other control the caption lies over. */
function sealCaptions(selectors) {
  const box = (n) => n.getBoundingClientRect();
  const meets = (a, b) =>
    a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
  // what a hand can reach: a bar left inert under an open page is not. The first screen's sky drifts its words under
  // every control of its chrome, the seals themselves included: they are the ground the seals stand on, not neighbours
  const controls = [
    ...document.querySelectorAll('button, a[href], [role=button], input, summary'),
  ].filter((n) => !n.closest('[inert], [hidden], [aria-hidden="true"], #drift-layer'));
  return selectors.map((selector) => {
    const seal = [...document.querySelectorAll(selector)].find((n) => n.getClientRects().length);
    if (!seal) return { selector, found: false };
    const caption = seal.querySelector(':scope > .seal-caption');
    const s = box(seal);
    const out = {
      selector,
      found: true,
      // the gate's mark is its drawn torii; every other seal's is its character
      glyph: seal.firstChild?.nodeName === 'svg' ? '⛩' : seal.firstChild?.textContent.trim(),
      label: seal.getAttribute('aria-label') || '',
      size: [Math.round(s.width), Math.round(s.height)],
    };
    if (!caption) return out;
    const c = box(caption);
    return {
      ...out,
      caption: caption.textContent,
      captionLang: caption.lang,
      seen:
        caption.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        parseFloat(getComputedStyle(caption).fontSize) >= 9,
      inView:
        c.left >= 0 && c.top >= 0 && c.right <= window.innerWidth && c.bottom <= window.innerHeight,
      // the caption stays with its own seal: inside it, or hanging from it by a hair
      onSeal:
        c.left >= s.left - 3 &&
        c.right <= s.right + 3 &&
        c.top >= s.top - 3 &&
        c.bottom <= s.bottom + 3,
      over: controls
        .filter((n) => !n.contains(seal) && !seal.contains(n) && n.getClientRects().length)
        .filter((n) => meets(c, box(n)))
        .map((n) => n.id || n.className || n.getAttribute('aria-label') || n.tagName),
    };
  });
}

/** Runs in the page: every item of the head on top (a room's bar, or a page's bar when a page stands), the three that
 * stand over it (Look, Notes, the report sign) and the root of the path under it: what each prints and where it
 * stands. A word is printed when its type is 9 px or more, it is not clipped away and it has a box; a word that a rule
 * of bars.css prints (Search, the two languages, the path's root) is read from that rule. A sign is drawn: a picture,
 * or the stroke of Back. */
function headItems() {
  const shown = (n) =>
    n.getClientRects().length > 0 &&
    n.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const printed = (control) => {
    const words = [];
    let drawn = 0;
    const walk = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      const text = node.nodeValue.trim();
      if (!text || !shown(node.parentElement)) continue;
      const style = getComputedStyle(node.parentElement);
      if (parseFloat(style.fontSize) < 9 || style.clipPath !== 'none') continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width >= 2 && r.height >= 2) words.push(text);
    }
    for (const n of [control, ...control.querySelectorAll('*')]) {
      if (!shown(n)) continue;
      if (n.nodeName === 'svg' && n.getBoundingClientRect().width >= 8) drawn += 1;
      for (const pseudo of ['::before', '::after']) {
        const style = getComputedStyle(n, pseudo);
        if (style.display === 'none' || !style.content.startsWith('"')) continue;
        const text = style.content.slice(1, -1).trim();
        const masked = (style.maskImage || style.webkitMaskImage || 'none') !== 'none';
        if (text) {
          if (parseFloat(style.fontSize) >= 9) words.push(text);
        } else if (parseFloat(style.width) >= 6 && parseFloat(style.height) >= 6 && masked)
          drawn += 1;
      }
    }
    return { words, drawn };
  };
  const role = (n) => {
    const id = n.id || '';
    if (/back$/.test(id)) return 'back';
    if (/home$/.test(id)) return 'home';
    if (n.matches('.bar-gate')) return 'gate';
    if (/search$/.test(id)) return 'search';
    if (/keep$|take$/.test(id)) return 'save';
    return id || n.className;
  };
  const bar =
    document.querySelector('#sheet > .sheet-bar[data-bar]') ||
    document.querySelector('#app > .chrome[data-bar]');
  if (!bar) return [];
  const found = [
    ...[...bar.children].flatMap((n) =>
      n.matches('.lang-switch')
        ? [...n.querySelectorAll('button')].map((button) => ['lang', button])
        : [[role(n), n]],
    ),
    ['look', document.querySelector('#bunki-look-seal')],
    ['notes', document.querySelector('#prototype-open')],
    ['report', document.querySelector('#bunki-reports-root .br-bug')],
    ['root', bar.parentElement.querySelector(':scope > .scale-thread > [data-scale-home]')],
    // a line of one pixel is the bar's own unseen text for a screen reader, not an item
  ].filter(([, n]) => n && shown(n) && n.getBoundingClientRect().width > 1.5);
  const meets = (a, b) =>
    a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
  return found.map(([name, n]) => {
    const r = n.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      role: name,
      ...printed(n),
      spoken: n.getAttribute('aria-label') || n.textContent.trim(),
      size: [Math.round(r.width), Math.round(r.height)],
      inView:
        r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
      reached: !!at && n.contains(at),
      over: found
        .filter(([, other]) => other !== n && meets(r, other.getBoundingClientRect()))
        .map(([other]) => other),
    };
  });
}

describe("Escape closes the page from the page's own three tools too", () => {
  // Tab inside a page leads on to Notes, the report sign and the look seal, which stand outside it
  for (const tool of ['#prototype-open', '#bunki-report-bug', '#bunki-look-seal'])
    it(
      `${tool}: one press, one step back, no error`,
      () =>
        onPage({ kind: 'word', id: '会う' }, async (page) => {
          await page.locator(tool).focus();
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.querySelector('#sheet'), null, {
            timeout: 5000,
          });
        }),
      60000,
    );
  // …and one step only: a page opened from a word's card in an article steps back to that card
  for (const tool of ['#sheet-back', '#prototype-open', '#bunki-report-bug'])
    it(
      `${tool}: the word's card in the article stands again`,
      () =>
        onPage({ kind: 'word', id: '会う', width: 390, height: 844 }, async (page) => {
          await page.goto(`${origin}/index.html?read=bunki-essay-n1-city`);
          await page.waitForFunction(() => document.body.dataset.ready === '1');
          const word = page.locator('#reader .tok.content').nth(2);
          await word.waitFor();
          for (let touch = 0; touch < 4 && !(await page.locator('#mini').count()); touch += 1) {
            const rung = await word.getAttribute('data-ladder-rung');
            await word.click();
            // the word is at "stage" before its card stands: one more touch then would open the card's page
            await page.waitForFunction((was) => {
              const now = document.querySelectorAll('#reader .tok.content')[2].dataset.ladderRung;
              return document.getElementById('mini') || (now !== was && now !== 'stage');
            }, rung ?? undefined);
          }
          await page.locator('#mini .mini-word').click();
          await page.locator('#sheet .headword').first().waitFor();
          await page.locator(tool).focus();
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.querySelector('#sheet'), null, {
            timeout: 5000,
          });
          await page.locator('#mini .mini-word').waitFor({ timeout: 5000 });
        }),
      60000,
    );
});

/** A64 (John, 2026-12-20: "This should depend on what mode, english, japanese ... as it is looks busy"): everything
 * the chrome names is named in the interface's one language. Since the new bars (bars.css; the owner's yes of
 * 2026-12-27) the head is printed words, not seals with captions: every item of the head (Back, Home, Menu, search,
 * Save, Look, Notes, the report sign, and the root of the path under it) prints its word or carries its drawn sign;
 * each word is English in the English interface and Japanese in the Japanese one; each item is seen, inside the window,
 * 44 by 44 at least, reached by a hand at its middle and over no other item; its spoken name is in the same language.
 * Only the language control names both languages. What is still a seal keeps the seal's rule (corridor.js
 * sealCaption): the first screen's gate, look and notes, the reader's 層, and 宙 on the cord of a wide window. The
 * same thing carries the same name on every screen, and a switch of the language on the bar leaves nothing behind in
 * the other one. */
describe('every seal says what it is in the interface language (M13, A64)', () => {
  const JA = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
  const LATIN = /[A-Za-z]/;
  const SIGN = /^\p{Script=Han}$/u;
  const ARTICLE = 'wikinews:1403';
  /** The head on top of each screen that has one. */
  const HEAD = {
    'word page': '#sheet > .sheet-bar[data-bar]',
    article: '#app > .chrome[data-bar]',
  };
  /** What is still a seal with its caption; 宙 only where the cord stands beside the column. */
  const SEALS = {
    'word page': { '#sheet > .scale-thread [data-scale-out]': '宙' },
    'first screen': {
      '#ginga-symbol': '⛩',
      '#ginga-theme-seal': '藍',
      '#prototype-open': '試',
    },
    article: {
      '#app > .scale-thread [data-scale-out]': '宙',
      '#layers-mark': '層',
    },
  };
  const sealsOf = (screen, width) =>
    Object.fromEntries(
      Object.entries(SEALS[screen]).filter(
        ([selector]) => width >= 1520 || !selector.includes('scale-out'),
      ),
    );
  /** The first screen's seals and the head's items that are one thing. */
  const ROLE = { '⛩': 'gate', 藍: 'look', 試: 'notes' };
  /** The screen's head and every seal of it are drawn and stand still, read each frame: a page that opens drops its
   * slip in from the top margin, and a seal read in the middle of that move stands above the window. A thing is moving
   * while it or any box around it plays a transition or an animation that ends. The app also places Notes anew by
   * script, up to 120 ms after a page opens, and for one frame it can lie over a neighbour: so every seal must have kept
   * its place for a quarter of a second, counted from this call. */
  let calls = 0;
  const ready = (page, screen, width) =>
    page.waitForFunction(
      ({ selectors, call }) => {
        const moving = (n) => {
          for (let box = n; box; box = box.parentElement)
            for (const a of box.getAnimations())
              if (
                a.playState === 'running' &&
                Number.isFinite(a.effect?.getComputedTiming().endTime)
              )
                return true;
          return false;
        };
        const seals = selectors.map((selector) =>
          [...document.querySelectorAll(selector)].find((n) => n.getClientRects().length),
        );
        if (!seals.every((seal) => seal && !moving(seal))) return false;
        const places = JSON.stringify([call, ...seals.map((seal) => seal.getBoundingClientRect())]);
        if (window.__sealPlaces?.places !== places)
          window.__sealPlaces = { places, since: performance.now() };
        return performance.now() - window.__sealPlaces.since >= 250;
      },
      {
        selectors: [
          ...(HEAD[screen] ? [HEAD[screen]] : []),
          ...Object.keys(sealsOf(screen, width)),
        ],
        call: (calls += 1),
      },
      { polling: 'raf' },
    );
  /** Every seal of the screen in the language `lang`; returns each seal's caption by its mark. */
  function inLanguage(seen, marks, screen, lang, width, when = '') {
    const names = {};
    for (const seal of seen) {
      const where = `${screen}${when} ${seal.selector}`;
      expect(seal, where).toMatchObject({ found: true, glyph: marks[seal.selector] });
      // a caption, seen, in the window, on its own seal and over no other control
      expect(seal.caption, where).toBeTruthy();
      expect(seal, where).toMatchObject({ seen: true, inView: true, onSeal: true, over: [] });
      if (lang === 'bi') {
        expect(seal.caption, where).toMatch(/^[A-Za-z][A-Za-z ]*$/);
        expect(seal.captionLang, where).toBe('en');
        expect(seal.label, where).toMatch(LATIN);
        expect(seal.label, where).not.toMatch(JA);
      } else {
        expect(seal.caption, where).toMatch(JA);
        expect(seal.caption, where).not.toMatch(LATIN);
        expect(seal.captionLang, where).toBe('ja');
        expect(seal.label, where).toMatch(JA);
      }
      // the seal keeps its own size; only the wide slip's 宙 grows down its cord, as its other beads do
      if (!(width >= 1520 && seal.selector.includes('scale-out')))
        expect(seal.size, where).toEqual([44, 44]);
      names[ROLE[seal.glyph] || seal.glyph] = seal.caption;
    }
    return names;
  }
  /** Every item of the head in the language `lang`; returns each item's word by what it is. */
  function headInLanguage(items, screen, lang, when = '') {
    const names = {};
    const where = `${screen}${when}`;
    // the head as it is on every page: Back, Home, Menu from the left; Notes and the report sign from the right
    expect(items.map((item) => item.role).slice(0, 3), where).toEqual(['back', 'home', 'gate']);
    expect(
      items.map((item) => item.role),
      where,
    ).toEqual(expect.arrayContaining(['notes', 'report']));
    for (const item of items) {
      const at = `${where} ${item.role} ${JSON.stringify(item.words)}`;
      expect(item, at).toMatchObject({ inView: true, reached: true, over: [] });
      expect(item.size[0], at).toBeGreaterThanOrEqual(44);
      expect(item.size[1], at).toBeGreaterThanOrEqual(44);
      // its word, or its sign: a picture, a stroke, or the one character that is the thing's own mark
      const words = item.words.filter((word) => !SIGN.test(word));
      expect(item.words.length + item.drawn, at).toBeGreaterThan(0);
      expect(item.spoken, at).toBeTruthy();
      // the language control is the one item that names both languages
      if (item.role === 'lang') continue;
      for (const word of words) {
        if (lang === 'bi') expect(word, at).toMatch(/^[A-Za-z][A-Za-z ]*$/);
        else {
          expect(word, at).toMatch(JA);
          expect(word, at).not.toMatch(LATIN);
        }
      }
      if (lang === 'bi') {
        expect(item.spoken, at).toMatch(LATIN);
        expect(item.spoken, at).not.toMatch(JA);
      } else expect(item.spoken, at).toMatch(JA);
      if (words.length) names[item.role] = words[0];
    }
    return names;
  }
  /** The tab bar's own visible word for Read says which language the interface is in. */
  const readTab = (page) => page.locator('#primary-tabs #tab-read').innerText();
  /** Any caption on the page in the other language, seal or not. */
  const strays = (page, lang) =>
    page.evaluate(
      ([lang, ja, latin]) =>
        [...document.querySelectorAll('.seal-caption')]
          .filter((n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
          .map((n) => n.textContent)
          .filter((t) => new RegExp(lang === 'bi' ? ja : latin, 'u').test(t)),
      [lang, JA.source, LATIN.source],
    );
  /** One screen: its head (if it has one) and its seals, each in the language. */
  async function screenInLanguage(page, screen, lang, width, when = '') {
    await ready(page, screen, width);
    const marks = sealsOf(screen, width);
    const seals = await page.evaluate(sealCaptions, Object.keys(marks));
    return {
      ...(HEAD[screen] ? headInLanguage(await page.evaluate(headItems), screen, lang, when) : {}),
      ...inLanguage(seals, marks, screen, lang, width, when),
    };
  }
  for (const [width, height] of [
    [390, 844],
    [1728, 1117],
  ])
    for (const lang of ['bi', 'ja'])
      it(`a word page, the first screen and an article at ${width} px, ${lang === 'bi' ? 'English' : 'Japanese'} interface`, async () => {
        await onPage({ kind: 'word', id: '会う', lang, width, height }, async (page) => {
          const other = lang === 'bi' ? 'ja' : 'bi';
          const names = [];
          names.push(await screenInLanguage(page, 'word page', lang, width));
          // the way out: 宙 on the cord of a wide window, Home in the page's bar under 1520
          await page
            .locator(
              width >= 1520
                ? '#sheet > .scale-thread [data-scale-out]'
                : '#sheet > .sheet-bar > .bar-home',
            )
            .click();
          await page.waitForFunction(() => !document.getElementById('sheet'));
          names.push(await screenInLanguage(page, 'first screen', lang, width));
          expect(await readTab(page)).toBe(lang === 'bi' ? 'Read' : '読む');
          expect(await strays(page, lang)).toEqual([]);
          await page.goto(`${origin}/index.html?read=${encodeURIComponent(ARTICLE)}`, {
            waitUntil: 'domcontentloaded',
          });
          await page.waitForSelector('#reader .tok[data-index]');
          names.push(await screenInLanguage(page, 'article', lang, width));
          expect(await readTab(page)).toBe(lang === 'bi' ? 'Read' : '読む');
          expect(await strays(page, lang)).toEqual([]);
          // one name per thing: the same item or mark says the same word on every screen
          for (const [thing, word] of Object.entries(Object.assign({}, ...names)))
            for (const screen of names)
              if (thing in screen) expect(screen[thing], thing).toBe(word);
          // the bar's language switch: everything follows at once, and nothing of the other language stays
          await page.locator('#app > .chrome #lang button').click();
          await page.waitForFunction(
            (word) => document.querySelector('#primary-tabs #tab-read')?.innerText === word,
            other === 'bi' ? 'Read' : '読む',
          );
          await ready(page, 'article', width);
          await expect
            .poll(async () => (await strays(page, other)).length, { timeout: 5000 })
            .toBe(0);
          await screenInLanguage(page, 'article', other, width, ' after the switch');
        });
      }, 120000);
});

/** The desk moves once (depth.css): on a wide screen the slip drops in from the top margin when its page or room is
 * entered, and the page or room drawn again under it (its data arriving, the language switched) neither mounts a new
 * slip that drops again nor drops the one it has. On a phone the slip has no drop. Counted in drop starts, after the
 * page has been drawn again at least once, not by waiting a time. */
describe('the slip drops in once', () => {
  const still = (page, selector) =>
    page.waitForFunction(
      (selector) => {
        const slip = document.querySelector(selector);
        if (!slip?.getClientRects().length) return false;
        for (let box = slip; box; box = box.parentElement)
          for (const a of box.getAnimations())
            if (a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime))
              return false;
        return true;
      },
      selector,
      { polling: 'raf' },
    );
  const slips = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__slips)));
  // the third walk holds the article's page for 0.8 s once its first slip is mounted, as a slow machine does before it
  // draws a frame: the slip is then drawn again before it was ever shown, and the one fall still has to be seen
  for (const [width, height, late] of [
    [390, 844, 0],
    [1728, 1117, 0],
    [1728, 1117, 800],
  ])
    it(`on a word page and on an article at ${width} px${late ? ', its first frame late' : ''}`, async () => {
      const drops = width >= 1520 ? 1 : 0;
      const open = { kind: 'word', id: '会う', width, height, slipCount: true, slipLate: late };
      await onPage(open, async (page) => {
        // the word page is composed again as its data arrives: the count is read once that has happened
        await page.waitForFunction(() => window.__slips.refreshes >= 1);
        await still(page, '#sheet > .scale-thread');
        const word = await slips(page);
        expect(word.falls, `word page at ${width}: ${JSON.stringify(word)}`).toEqual({
          sheet: drops,
          room: 0,
        });
        await page.goto(`${origin}/index.html?read=${encodeURIComponent('wikinews:1403')}`, {
          waitUntil: 'domcontentloaded',
        });
        await page.waitForSelector('#reader .tok[data-index]');
        await still(page, '#app > .scale-thread');
        // and the room drawn again on purpose: the bar's language switch redraws it where it stands
        const before = await slips(page);
        await page.locator('#app > .chrome #lang button').click();
        await page.waitForFunction(
          () => document.querySelector('#primary-tabs #tab-read')?.innerText === '読む',
        );
        await still(page, '#app > .scale-thread');
        const article = await slips(page);
        const where = `article at ${width}: ${JSON.stringify({ before, article })}`;
        expect(article.mounts.room, where).toBeGreaterThan(before.mounts.room);
        expect(article.mounts.room, where).toBeGreaterThanOrEqual(3);
        expect(article.falls, where).toEqual({ sheet: 0, room: drops });
      });
    }, 120000);
});

describe('the one question on the word page', () => {
  const state = (page) =>
    page.evaluate(() => ({
      above: document.querySelectorAll('#sheet .depth-word').length,
      pressed: [
        ...document.querySelectorAll('#sheet [data-familiarity-tap][aria-pressed="true"]'),
      ].map((n) => n.dataset.familiarityTap),
      said: document.getElementById('depth-basis')?.dataset.said || null,
      captures: window.__BUNKI_STUDY_BRIDGE__
        .getBridge()
        .readCaptures()
        .map((row) => row.kind),
    }));
  const answer = async (page, kind, captures) => {
    await page.locator(`#sheet [data-familiarity-tap="${kind}"]`).click();
    await page.waitForFunction(
      ([kind, captures]) =>
        window.__BUNKI_STUDY_BRIDGE__.getBridge().readCaptures().length === captures &&
        document
          .querySelector(`#sheet [data-familiarity-tap="${kind}"]`)
          ?.getAttribute('aria-pressed') === 'true' &&
        !!document.getElementById('depth-basis')?.dataset.said,
      [kind, captures],
    );
    // a save that would take the answer back has had its time
    await page.waitForTimeout(400);
    return state(page);
  };

  it('is asked once, keeps each answer in both records, and is never taken back by pressing it again', async () => {
    await onPage({ kind: 'word', id: '会う', width: 390, height: 844 }, async (page, open) => {
      expect(await state(page)).toEqual({ above: 0, pressed: [], said: null, captures: [] });
      expect(await answer(page, 'known', 1)).toEqual({
        above: 0,
        pressed: ['known'],
        said: 'known',
        captures: ['known'],
      });
      expect((await answer(page, 'known', 2)).said).toBe('known');
      expect(await answer(page, 'unsure', 3)).toMatchObject({
        pressed: ['unsure'],
        said: 'not-yet',
      });
      expect(await answer(page, 'unknown', 4)).toMatchObject({
        pressed: ['unknown'],
        said: 'not-yet',
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!window.__BUNKI_OPEN_ENTRY);
      await open();
      expect(await state(page)).toMatchObject({ above: 0, pressed: ['unknown'], said: 'not-yet' });
    });
  }, 90000);
});

describe('the word page while its study part is on the way', () => {
  it.each([
    ['late', 2500],
    ['missing', 0],
  ])(
    'the study part is %s: the line under the reading keeps its height, and the footer alone asks',
    async (how, wait) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      try {
        await context.route('**/shared-study-engine/client/engine.mjs', async (route) => {
          if (how === 'missing') return route.abort();
          await new Promise((done) => setTimeout(done, wait));
          return route.continue();
        });
        const page = await context.newPage();
        page.setDefaultTimeout(30000);
        await page.addInitScript(() => {
          window.localStorage.setItem('kairo-ui-lang', 'bi');
          window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
        });
        await page.goto(`${origin}/index.html`, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => !!window.__BUNKI_OPEN_ENTRY?.has('word', '会う'));
        const seen = await page.evaluate(async () => {
          const heights = new Set();
          let pairs = 0;
          let framesBefore = 0;
          window.__BUNKI_OPEN_ENTRY.open('word', '会う');
          const until = performance.now() + 9000;
          let asked = 0;
          while (performance.now() < until && (!asked || performance.now() < asked + 800)) {
            await new Promise((done) => window.requestAnimationFrame(done));
            const line = document.getElementById('depth-basis');
            if (!line?.offsetHeight) continue;
            heights.add(line.offsetHeight);
            pairs = Math.max(pairs, document.querySelectorAll('#sheet .depth-word').length);
            if (!document.querySelector('#sheet [data-familiarity-tap]')) framesBefore += 1;
            else asked ||= performance.now();
          }
          const taps = [...document.querySelectorAll('#sheet [data-familiarity-tap]')];
          return { heights: [...heights], pairs, framesBefore, asks: taps.length };
        });
        expect(seen).toMatchObject({ pairs: 0, asks: 3 });
        expect(seen.heights).toHaveLength(1);
        if (how === 'late') expect(seen.framesBefore).toBeGreaterThan(3);
      } finally {
        await context.close();
      }
    },
    60000,
  );
});

describe('the words on both pages', () => {
  const BUILDERS_WORDS =
    /canonical|residual|visual strokes|jis2004|not in library|ライブラリ外|元の形|\bunseen\b|pending sync|semantic link|ungraded|reading encounters|familiarity signal|KanjiVG 未収録|positional evidence|\(\+\d+\)|\bundefined\b|\bnull\b|\bNaN\b/iu;
  const PAGES = [
    ['word', '会う'],
    ['word', '運営'],
    ['kanji', '傾'],
    ['kanji', '毎'],
    ['kanji', '職'],
    ['kanji', '丐'],
  ];
  it.each(PAGES.flatMap(([kind, id]) => ['bi', 'ja'].map((lang) => [kind, id, lang])))(
    '%s %s (%s) reads as a dictionary, folds open, controls named',
    async (kind, id, lang) => {
      await onPage({ kind, id, lang }, async (page) => {
        const words = await page.evaluate(() => {
          const sheet = document.getElementById('sheet');
          for (const fold of sheet.querySelectorAll('details')) fold.open = true;
          // Sources credits each data set by its own name; that is what the line is for
          sheet.querySelector('details.entry-sources')?.remove();
          const names = [...sheet.querySelectorAll('[aria-label], [title]')].flatMap((n) => [
            n.getAttribute('aria-label'),
            n.getAttribute('title'),
          ]);
          return [...sheet.innerText.split('\n'), ...names].filter(Boolean);
        });
        expect(words.filter((line) => BUILDERS_WORDS.test(line))).toEqual([]);
        if (id === '傾') {
          const line = await page.locator('#sheet [data-radical]').innerText();
          expect(line).toMatch(lang === 'ja' ? /「人」の変形/u : /a form of 人/u);
        }
      });
    },
    60000,
  );
});

/** Runs in the page: each word in the prose under `scope`, brought to the middle of the screen, and every one of its
 * glyphs whose centre lands on something other than that word (a neighbour's 44px reach, or anything else). */
function glyphCentres(scope) {
  const WORD = '.japanese-lookup-word, .tok[data-index], .sentence-tok';
  const plain = (n) => {
    const copy = n.cloneNode(true);
    copy.querySelectorAll('rt, rp, .tok-en').forEach((x) => x.remove());
    return copy.textContent.replace(/\s+/gu, '');
  };
  const named = (n) =>
    !n
      ? 'nothing'
      : n.closest(WORD)
        ? plain(n.closest(WORD))
        : `<${n.tagName.toLowerCase()}.${String(n.className).split(' ')[0]}>`;
  const found = { words: 0, glyphs: 0, wrong: [] };
  // a word that holds other words (an example's sentence door) is pressed through them
  const words = [...document.querySelector(scope).querySelectorAll(WORD)].filter(
    (n) => !n.querySelector(WORD),
  );
  for (const word of words) {
    if (!word.getClientRects().length) continue;
    if (!word.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    word.scrollIntoView({ block: 'center' });
    found.words += 1;
    const walk = document.createTreeWalker(word, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      if (node.parentElement.closest('rt, rp, .tok-en')) continue;
      let at = 0;
      for (const glyph of node.data) {
        const start = at;
        at += glyph.length;
        if (!glyph.trim()) continue;
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, at);
        for (const box of range.getClientRects()) {
          if (box.width < 1 || box.height < 1) continue;
          found.glyphs += 1;
          const x = box.left + box.width / 2;
          const y = box.top + box.height / 2;
          const hit = document.elementFromPoint(x, y);
          if (hit?.closest(WORD) !== word)
            found.wrong.push(`${glyph} of ${plain(word)} → ${named(hit)}`);
        }
      }
    }
  }
  return found;
}

// M12 · John on the change tour (2026-12-20): a tapped word must open its own entry, "APP WIDE". The word check found the
// centre of な opening 大雨 and of 義 opening 何で: a later piece of prose was its own layer, so its words' 44px reach lay
// over the end of the word before it. Every glyph of every word in each sample is pressed at its centre, in the page.
describe('a tapped word is its own (M12)', () => {
  const ARTICLE = 'adapt-n3:jawiki:5238864-s63';
  const TYPES = {
    ...MIME,
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.wasm': 'application/wasm',
    '.woff': 'font/woff',
    '.webmanifest': 'application/manifest+json',
  };
  let site, built;
  beforeAll(async () => {
    const root = resolveCorridorSite();
    site = createServer((req, res) => {
      const path = decodeURIComponent((req.url || '/').split('?')[0]);
      const file = resolve(root, path === '/' ? 'index.html' : path.replace(/^\/+/, ''));
      if (!file.startsWith(root + sep) || !existsSync(file)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    await new Promise((done) => site.listen(0, '127.0.0.1', done));
    built = `http://127.0.0.1:${site.address().port}`;
  }, 180000);
  afterAll(() => new Promise((done) => (site ? site.close(done) : done())));

  for (const [width, height] of [
    [1728, 1080],
    [390, 844],
  ]) {
    it(`on a word page and its examples at ${width}`, async () => {
      await onPage({ kind: 'word', id: '食べる', width, height, base: built }, async (page) => {
        await page.waitForSelector('#sheet .example-ja .sentence-tok');
        const seen = await page.evaluate(glyphCentres, '#sheet');
        expect(seen.wrong).toEqual([]);
        expect(seen.words).toBeGreaterThan(20);
      });
    }, 90000);

    it(`on a kanji page at ${width}`, async () => {
      await onPage({ kind: 'kanji', id: '配', width, height, base: built }, async (page) => {
        await page.evaluate(() => {
          for (const fold of document.querySelectorAll('#sheet details')) fold.open = true;
        });
        await page.waitForTimeout(500);
        const seen = await page.evaluate(glyphCentres, '#sheet');
        expect(seen.wrong).toEqual([]);
        expect(seen.words).toBeGreaterThan(100);
      });
    }, 90000);

    it(`in an article at ${width}`, async () => {
      const context = await browser.newContext({
        viewport: { width, height },
        serviceWorkers: 'block',
      });
      try {
        await context.addInitScript(() => {
          window.localStorage.setItem('kairo-ui-lang', 'bi');
          window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
        });
        const page = await context.newPage();
        page.setDefaultTimeout(30000);
        await page.goto(`${built}/?read=${encodeURIComponent(ARTICLE)}&ui=bi`, {
          waitUntil: 'domcontentloaded',
        });
        await page.waitForSelector('#reader .tok[data-index]');
        await page.evaluate(() => document.fonts.ready);
        const seen = await page.evaluate(glyphCentres, '#app');
        expect(seen.wrong).toEqual([]);
        expect(seen.words).toBeGreaterThan(150);
      } finally {
        await context.close();
      }
    }, 90000);
  }
});

describe('the kanji tiles on the word page', () => {
  it('hold their kanji at twice the text size, and are 48 px at the usual one', async () => {
    await onPage({ kind: 'word', id: '運営', width: 390, height: 844 }, async (page) => {
      const tiles = await page.evaluate(() =>
        [...document.querySelectorAll('#sheet .entry-row .row-glyph')].map((tile) => {
          const size = parseFloat(getComputedStyle(tile).fontSize);
          const usual = tile.getBoundingClientRect();
          tile.style.fontSize = `${size * 2}px`;
          // a kanji is one em each way, in the middle of its own line
          const range = document.createRange();
          range.selectNodeContents(tile);
          const text = range.getBoundingClientRect();
          const box = tile.getBoundingClientRect();
          const middle = text.top + text.height / 2;
          return {
            usual: [usual.width, usual.height],
            holds:
              text.left >= box.left - 1 &&
              text.left + size * 2 <= box.right + 1 &&
              middle - size >= box.top - 1 &&
              middle + size <= box.bottom + 1,
          };
        }),
      );
      expect(tiles.length).toBeGreaterThanOrEqual(2);
      for (const tile of tiles) expect(tile).toEqual({ usual: [48, 48], holds: true });
    });
  }, 60000);
});

describe('the kanji page, one character and one order', () => {
  /** Runs in the page: every place the page draws its own character large, and where each piece stands. */
  const layout = (id) => {
    const sheet = document.getElementById('sheet');
    const top = (n) => (n ? n.getBoundingClientRect().top : null);
    const at = (selector) => top(sheet.querySelector(selector));
    const drawn = [];
    for (const n of sheet.querySelectorAll('.kj-book *')) {
      const own = [...n.childNodes].some((c) => c.nodeType === 3 && c.nodeValue.trim() === id);
      if (!own || parseFloat(getComputedStyle(n).fontSize) < 40) continue;
      const r = n.getBoundingClientRect();
      n.scrollIntoView({ block: 'center' });
      const q = n.getBoundingClientRect();
      const seen = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      if (r.width > 1 && n.contains(seen)) drawn.push('printed');
    }
    sheet.scrollTop = 0;
    const visible = (n) => n.checkVisibility() && n.getBoundingClientRect().width > 60;
    for (const n of sheet.querySelectorAll('.kj-book svg, .kj-book canvas'))
      if (visible(n) && !n.closest('.sp-stage')) drawn.push('diagram');
    for (const n of sheet.querySelectorAll('.sp-stage')) if (visible(n)) drawn.push('brush');
    return {
      drawn,
      brush: at('.sp-stage') ?? at('.hero-glyph'),
      readings: at('dl.kj-readings'),
      meaning: at('.kj-mean'),
      parts: at('.kj-built'),
      words: at('.kj-words'),
      listed: [...sheet.querySelectorAll('[data-component]')].map((n) => n.dataset.component),
      radicals: sheet.querySelectorAll('[data-radical]').length,
      wide: sheet.scrollWidth - sheet.clientWidth,
    };
  };
  it.each([
    ['傾', 390, 'brush'],
    ['傾', 1728, 'brush'],
    ['職', 390, 'brush'],
    ['門', 390, 'brush'],
    ['運', 1728, 'brush'],
    ['丐', 390, 'printed'],
  ])(
    '%s at %i px is drawn once (%s), then readings, meaning, parts, words',
    async (id, width, how) => {
      await onPage({ kind: 'kanji', id, width, height: width < 600 ? 844 : 1050 }, async (page) => {
        if (how === 'brush') await page.waitForSelector('#sheet .sp-stage svg');
        await page.waitForTimeout(1200); // the stroke groups of 職 and 門 arrive after the page
        const found = await page.evaluate(layout, id);
        expect(found.drawn).toEqual([how]);
        expect(found.wide).toBeLessThanOrEqual(0);
        const { brush, readings, meaning, parts, words } = found;
        expect([readings, meaning, parts, words]).toEqual(
          [readings, meaning, parts, words].toSorted((a, b) => a - b),
        );
        // above them on a phone, beside them on a desk
        if (width < 600) expect(brush).toBeLessThan(readings);
        else expect(brush).toBeLessThan(meaning);
        // no part stands twice, under one code or under two (⻌ and 辶 are one shape)
        expect(found.listed.length).toBe(new Set(found.listed).size);
        if (id === '傾') {
          expect(found.listed).toEqual(['亻', '頃']);
          expect(found.radicals).toBe(1);
        }
        if (id === '運') expect(found.listed).toEqual(['軍', '辶']);
      });
    },
    60000,
  );
});

/** The path through the text on a phone is the head's second line (bars.css). The step you are on is free under a
 * finger and nothing stands over it. A word's page has no sign in that line; on an article narrower than 430 px the
 * report sign closes the line at its right end, and the room the path has ends before it. */
describe('the strip on a phone', () => {
  /** Runs in the page: the step you are on, whether a finger at its middle reaches it, the signs that stand in its line,
   * and where the path's own room ends (its box less what it keeps free at its end). */
  const strip = () => {
    const sheet = document.getElementById('sheet');
    const rail =
      sheet?.querySelector(':scope > .scale-thread') ||
      document.querySelector('#app > .scale-thread');
    const now = rail.querySelector('[aria-current="step"]');
    const r = now.getBoundingClientRect();
    const seen = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const seals = [...document.querySelectorAll('button, a')]
      .filter((n) => !n.closest('.scale-thread') && !sheet?.contains(n) && n.checkVisibility())
      .filter((n) => !n.closest('[inert], [hidden], [aria-hidden="true"]'))
      // what is on top there, not what a page above it covers
      .filter((n) => {
        const q = n.getBoundingClientRect();
        const top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
        return !!top && n.contains(top);
      })
      .map((n) => n.getBoundingClientRect())
      .filter((q) => q.width && q.top < r.bottom && q.bottom > r.top);
    const steps = [...rail.children].map((n) => n.getBoundingClientRect().width);
    const box = rail.getBoundingClientRect();
    return {
      step: now.textContent.trim(),
      free: !!seen && now.contains(seen),
      clear: seals.every((q) => r.right <= q.left),
      seals: seals.length,
      steps: steps.length,
      end:
        box.left +
        rail.clientLeft +
        rail.clientWidth -
        (parseFloat(getComputedStyle(rail).paddingInlineEnd) || 0),
      firstSeal: seals.length ? Math.min(...seals.map((q) => q.left)) : null,
    };
  };
  const onPhone = async (width, address, use) => {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    try {
      await context.addInitScript(() =>
        window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1'),
      );
      const page = await context.newPage();
      await page.goto(`${origin}/index.html?${address}`);
      await use(page);
    } finally {
      await context.close();
    }
  };
  it.each([390, 320])(
    'at %i px the word and then its kanji stand free in the line, and no sign stands in it',
    async (width) => {
      await onPhone(
        width,
        `read=bunki-read-n2-japan-us-chip-fab&word=${encodeURIComponent('運営')}`,
        async (page) => {
          await page.waitForSelector('#sheet [data-word-sheet-footer]', { timeout: 30000 });
          await page.waitForTimeout(1500);
          expect(await page.evaluate(strip)).toMatchObject({
            step: '運営',
            free: true,
            clear: true,
            seals: 0,
          });
          await page.locator('#sheet .entry-rows .entry-row').first().click();
          await page.waitForSelector('#sheet .kj-hero .sp-stage svg', { timeout: 30000 });
          await page.waitForTimeout(1500);
          expect(await page.evaluate(strip)).toMatchObject({
            step: '運',
            free: true,
            clear: true,
            seals: 0,
          });
        },
      );
    },
    90000,
  );
  it.each([390, 320])(
    "at %i px the report sign closes an article's line, and the path ends before it",
    async (width) => {
      await onPhone(width, 'read=bunki-read-n2-japan-us-chip-fab', async (page) => {
        await page.waitForSelector('#reader .tok[data-index]', { timeout: 30000 });
        await page.waitForSelector('#app > .scale-thread [aria-current="step"]');
        await page.waitForTimeout(1500);
        const line = await page.evaluate(strip);
        expect(line).toMatchObject({ free: true, clear: true, seals: 1 });
        expect(line.end).toBeLessThanOrEqual(line.firstSeal);
        // scrolled to its end, the last place of the path still ends before the sign
        const last = await page.evaluate(() => {
          const rail = document.querySelector('#app > .scale-thread');
          rail.scrollLeft = rail.scrollWidth;
          return Math.max(...[...rail.children].map((n) => n.getBoundingClientRect().right));
        });
        expect(last).toBeLessThanOrEqual(line.firstSeal + 0.5);
      });
    },
    90000,
  );
});

describe('the page built before the tap', () => {
  it('is ready also when the word is still on its way to its card, as on a slow phone', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    try {
      await context.addInitScript(() => {
        window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
        window.localStorage.setItem('kairo-word-ladder-demo-v1', '1');
        // the word travels for 1.2 s: past the moment its page is due to be built
        const { animate } = window.Element.prototype;
        window.Element.prototype.animate = function (frames, options) {
          const slow = options?.id === 'kairo-cut' ? { ...options, duration: 1200 } : options;
          return animate.call(this, frames, slow);
        };
      });
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      await page.goto(`${origin}/index.html?read=bunki-read-n2-japan-us-chip-fab`);
      const word = page.locator('#reader .tok[data-prose-label="運営"]').first();
      await word.waitFor();
      await page.waitForTimeout(900);
      for (let tap = 0; tap < 3 && !(await page.locator('#mini').count()); tap += 1) {
        await word.tap();
        await page.waitForTimeout(500);
      }
      await page.waitForSelector('.cut-word', { state: 'detached' });
      await page.waitForTimeout(1000);
      await page.locator('#mini .mini-word').tap();
      await page.waitForSelector('#sheet');
      expect(await page.locator('#sheet').getAttribute('data-built')).toBe('ahead');
    } finally {
      await context.close();
    }
  }, 60000);
});

describe('the slip that asks where a held word goes, on a phone', () => {
  const STORY = 'bunki-read-n2-japan-us-chip-fab';
  const onTouch = async ({ width, height = 844, address = `read=${STORY}` }, use) => {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
    });
    try {
      await context.route('**/v1/audio/**', (route) =>
        route.request().method() === 'POST' ? route.abort() : route.continue(),
      );
      await context.addInitScript(() => {
        window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
        window.localStorage.setItem('kairo-word-ladder-demo-v1', '1');
      });
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      await page.goto(`${origin}/index.html?${address}`);
      await page.waitForSelector('#reader .tok[data-index]');
      await use(page);
    } finally {
      await context.close();
    }
  };
  /** A finger that stays on the word until the slip asks. */
  const hold = async (page, word) => {
    await word.scrollIntoViewIfNeeded();
    await word.evaluate((node) => node.setAttribute('data-held', ''));
    await page.waitForTimeout(400);
    const box = await word.boundingBox();
    const finger = await page.context().newCDPSession(page);
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2, radiusX: 5, radiusY: 5 };
    await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await page.waitForSelector('#seal-strip');
    await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await finger.detach();
    await page.waitForTimeout(400);
  };
  const inReview = async (page) => {
    await page.locator('#seal-strip-review').click();
    await page.waitForSelector('#seal-strip[data-mode="placed"]');
    await page.waitForFunction(() => !document.querySelector('.seal-stamp, .seal-flight'));
    await page.waitForTimeout(400);
  };
  const newList = async (page, name) => {
    if (await page.locator('#seal-strip[data-mode="placed"]').count())
      await page.locator('#seal-strip-move').click();
    await page.locator('#seal-strip-new').click();
    await page.locator('#seal-strip-name').fill(name);
    await page.locator('#seal-strip-create').click();
    await page.waitForSelector('#seal-strip[data-mode="placed"]');
    await page.waitForTimeout(300);
  };
  /** Runs in the page: how far the slip stands from its word, which controls it lies on, where the page's own dock begins,
   * and which of its own controls are cut or need a scroll. */
  const slip = () => {
    const strip = document.getElementById('seal-strip');
    const r = strip.getBoundingClientRect();
    const held = document.querySelector('[data-held]').getBoundingClientRect();
    const sheet = document.querySelector('#sheet[data-sheet-frame]');
    const onSlip = (x, y) => strip.contains(document.elementFromPoint(x, y));
    const lies = [...document.querySelectorAll('button, a[href], input, summary')]
      .filter((node) => !strip.contains(node) && !node.closest('[inert], [hidden]'))
      .filter((node) => node.checkVisibility({ visibilityProperty: true }))
      .filter((node) => {
        const b = node.getBoundingClientRect();
        if (!b.width || b.right <= r.left || b.left >= r.right) return false;
        if (b.bottom <= r.top || b.top >= r.bottom) return false;
        return [
          [b.left + b.width / 2, b.top + b.height / 2],
          [b.left + 2, b.top + 2],
          [b.right - 2, b.top + 2],
          [b.left + 2, b.bottom - 2],
          [b.right - 2, b.bottom - 2],
        ].some(([x, y]) => onSlip(x, y));
      })
      .map((node) => (node.getAttribute('aria-label') || node.textContent).trim().slice(0, 30));
    const inner = {
      top: r.top + strip.clientTop,
      bottom: r.top + strip.clientTop + strip.clientHeight,
    };
    return {
      gap: Math.round(r.top >= held.bottom - 1 ? r.top - held.bottom : held.top - r.bottom),
      wordSeen: held.top >= 0 && held.bottom <= window.innerHeight,
      lies,
      aboveFoot:
        !sheet ||
        r.bottom <= sheet.getBoundingClientRect().top + sheet.clientTop + sheet.clientHeight,
      cut: [...strip.querySelectorAll('button, input')]
        .filter((node) => node.checkVisibility())
        .filter((node) => {
          const b = node.getBoundingClientRect();
          return b.top < inner.top - 0.5 || b.bottom > inner.bottom + 0.5;
        })
        .map((node) => node.textContent.trim().slice(0, 30)),
      scrolls: strip.scrollHeight > strip.clientHeight + 1,
    };
  };

  /** The page has every part it waits for: nothing in it has changed for more than a second. */
  const quiet = (page) =>
    page.evaluate(
      () =>
        new Promise((done) => {
          let last = performance.now();
          const watch = new MutationObserver(() => {
            last = performance.now();
          });
          watch.observe(document.getElementById('sheet'), { childList: true, subtree: true });
          const look = () => {
            if (performance.now() - last < 1200) return setTimeout(look, 100);
            watch.disconnect();
            done();
          };
          look();
        }),
    );
  it.each([
    [390, 'the title', 0],
    [320, 'the title', 0],
    [390, 'a word of an example', 6],
    [320, 'a word of an example', 6],
  ])(
    "at %i px, for %s on a word's page, it stands beside the word, above the page's foot and on no button, before and after the pick",
    async (width, which, at) => {
      const address = `read=${STORY}&word=${encodeURIComponent('運営')}`;
      await onTouch({ width, address }, async (page) => {
        await page.waitForSelector('#sheet [data-word-sheet-footer]');
        await page.waitForSelector('#sheet .dictionary-senses');
        await quiet(page);
        const words = page
          .locator('#sheet .example .sentence-tok, #sheet .japanese-lookup-word')
          .filter({ visible: true, hasText: /[一-鿿]/u });
        await hold(page, words.nth(at));
        const right = { lies: [], aboveFoot: true, wordSeen: true };
        const asking = await page.evaluate(slip);
        expect(asking).toMatchObject(right);
        expect(asking.gap).toBeGreaterThanOrEqual(0);
        expect(asking.gap).toBeLessThanOrEqual(80);
        await inReview(page);
        const placed = await page.evaluate(slip);
        expect(placed).toMatchObject(right);
        expect(placed.gap).toBeGreaterThanOrEqual(0);
        expect(placed.gap).toBeLessThanOrEqual(80);
      });
    },
    90000,
  );

  it('with three lists of his own it opens whole: the older lists fold, and nothing below them is cut', async () => {
    await onTouch({ width: 390 }, async (page) => {
      const words = page
        .locator('#reader .tok[data-index]:not(.particle):not(.named)')
        .filter({ hasText: /[一-鿿]/u });
      await hold(page, words.nth(4));
      for (const name of ['仕事', '旅', 'ニュースの語']) await newList(page, name);
      await page.keyboard.press('Escape');
      await page.waitForSelector('#seal-strip', { state: 'detached' });
      await page.evaluate(() => document.querySelector('[data-held]').removeAttribute('data-held'));
      await hold(page, words.nth(12));
      expect(await page.evaluate(slip)).toMatchObject({ cut: [], scrolls: false });
    });
  }, 90000);

  it('on the smallest phone (320 by 568) it shows all it asks without a scroll of its own', async () => {
    await onTouch({ width: 320, height: 568 }, async (page) => {
      const words = page
        .locator('#reader .tok[data-index]:not(.particle):not(.named)')
        .filter({ hasText: /[一-鿿]/u });
      await hold(page, words.nth(12));
      expect(await page.evaluate(slip)).toMatchObject({ cut: [], scrolls: false });
    });
  }, 90000);

  it('Close in the panel of Saved today stands before the report sign, and a finger at its middle reaches it', async () => {
    await onTouch({ width: 390 }, async (page) => {
      const words = page
        .locator('#reader .tok[data-index]:not(.particle):not(.named)')
        .filter({ hasText: /[一-鿿]/u });
      await hold(page, words.nth(4));
      await inReview(page);
      await page.keyboard.press('Escape');
      await page.locator('#saved-today').tap();
      await page.waitForSelector('#save-place-panel.is-drawer .save-place-word');
      await page.waitForTimeout(800);
      const close = await page.evaluate(() => {
        const node = document.querySelector(
          '#save-place-panel .save-place-head > button:last-of-type',
        );
        const r = node.getBoundingClientRect(),
          sign = document.querySelector('#bunki-reports-root .br-bug').getBoundingClientRect();
        return {
          name: node.textContent.trim() || node.getAttribute('aria-label'),
          reached: node.contains(
            document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2),
          ),
          apart: r.right <= sign.left || r.bottom <= sign.top || r.top >= sign.bottom,
        };
      });
      expect(close).toMatchObject({ reached: true, apart: true });
    });
  }, 90000);
});

describe('the two pages are one place', () => {
  it.each([1728, 1440, 1024])(
    'at %i px their paper is the same width, and the same printed sky stands beside it',
    async (width) => {
      const ground = () => {
        const sheet = document.getElementById('sheet');
        const paper = getComputedStyle(sheet, '::before');
        const own = getComputedStyle(sheet);
        return {
          paper: Math.round(parseFloat(paper.width)),
          sky: own.backgroundImage,
          ground: own.backgroundColor,
        };
      };
      const found = {};
      for (const [kind, id] of [
        ['word', '運営'],
        ['kanji', '運'],
      ])
        await onPage({ kind, id, width, height: 900 }, async (page) => {
          found[kind] = await page.evaluate(ground);
        });
      expect(Math.abs(found.word.paper - found.kanji.paper)).toBeLessThanOrEqual(2);
      expect(found.word.paper).toBeLessThan(width);
      expect(found.word.sky).toBe(found.kanji.sky);
      expect(found.word.ground).toBe(found.kanji.ground);
    },
    60000,
  );
});

/** Runs in the page: how far the ink's darkness jumps, at worst, along any one stroke of the character at rest, as a
 * share of the way from bare paper to the fullest ink. Read across the stroke's whole width, on either side of each
 * point of its middle line, where no other stroke lies. `bare` first paints the living brush's own sprite as this page
 * showed it until 2026-12-16: the fault, kept as this reader's control. */
async function worstBreak({ char, bare }) {
  const { INK, player } = window.__BRUSH;
  const root = document.querySelector('#sheet .sp-root');
  const canvas = root.querySelector('canvas.sp-ink-canvas');
  const glyph = await player.resolveLbmGlyphSource(char);
  const strokes = glyph.animcjkGlyph
    ? INK.deriveStrokes(glyph.animcjkGlyph.strokes, glyph.animcjkGlyph.medians)
    : INK.strokesFromKanjiVG(glyph.paths);
  const size = canvas.width;
  const copy = document.createElement('canvas');
  copy.width = copy.height = size;
  const pen = copy.getContext('2d', { willReadFrequently: true });
  if (bare) {
    pen.fillStyle = '#f0e8d4';
    pen.fillRect(0, 0, size, size);
    strokes.forEach((stroke, i) => {
      const sprite = INK.buildSpriteCanvas(stroke, 7 + i * 977, size);
      const ink = sprite.getContext('2d');
      ink.globalCompositeOperation = 'source-in';
      ink.fillStyle = '#1f3766';
      ink.fillRect(0, 0, size, size);
      pen.globalAlpha = 0.94;
      pen.drawImage(sprite, 0, 0);
    });
  } else pen.drawImage(canvas, 0, 0);
  const px = pen.getImageData(0, 0, size, size).data;
  const light = (x, y) => {
    const i = (Math.round((y * size) / 1024) * size + Math.round((x * size) / 1024)) * 4;
    return 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
  };
  const inside = pen.constructor.prototype.isPointInPath.bind(pen);
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.lineWidth = 10;
  const shapes = strokes.map((stroke) => new window.Path2D(stroke.outline));
  const over = (own, x, y) =>
    shapes.some((s, i) => i !== own && (inside(s, x, y) || pen.isPointInStroke(s, x, y)));
  const STEP = 4;
  const runs = strokes.map((stroke, own) => {
    const run = [];
    for (let at = 0; at <= stroke.L; at += STEP) {
      const { p, dir } = INK.pointAt(stroke.medPts, stroke.cum, at / stroke.L);
      const seen = [];
      for (const side of [1, -1])
        for (let off = side === 1 ? 0 : 3; off < 120; off += 3) {
          const x = p[0] - dir[1] * off * side;
          const y = p[1] + dir[0] * off * side;
          if (!inside(shapes[own], x, y) || pen.isPointInStroke(shapes[own], x, y)) break;
          if (!over(own, x, y)) seen.push(light(x, y));
        }
      run.push(seen.length >= 5 ? seen.reduce((a, b) => a + b, 0) / seen.length : null);
    }
    return run;
  });
  const all = runs.flat().filter((v) => v !== null);
  const paper = light(40, 40);
  const full = all.reduce((a, b) => (Math.abs(b - paper) > Math.abs(a - paper) ? b : a), paper);
  let worst = { jump: 0 };
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  runs.forEach((run, stroke) => {
    for (let i = 3; i < run.length - 3; i++) {
      const near = [run.slice(i - 3, i), run.slice(i + 1, i + 4)];
      if (near.flat().includes(null)) continue;
      const jump = Math.abs(mean(near[0]) - mean(near[1])) / Math.abs(full - paper);
      if (jump > worst.jump)
        worst = { jump: +jump.toFixed(3), stroke: stroke + 1, at: +(i / run.length).toFixed(2) };
    }
  });
  // and anywhere in a stroke: a flat patch the hairs never reached, beside full ink (squares of 12, set 24 apart)
  let patch = { step: 0 };
  shapes.forEach((shape, own) => {
    const cell = new Map();
    const at = (cx, cy) => {
      const key = cx * 100 + cy;
      if (!cell.has(key)) {
        const lit = [];
        for (let dx = 0; dx <= 12; dx += 3)
          for (let dy = 0; dy <= 12; dy += 3) {
            const x = cx * 12 + dx;
            const y = cy * 12 + dy;
            if (inside(shape, x, y) && !pen.isPointInStroke(shape, x, y) && !over(own, x, y))
              lit.push(light(x, y));
          }
        cell.set(key, lit.length === 25 ? mean(lit) : null);
      }
      return cell.get(key);
    };
    for (let cx = 0; cx < 83; cx++)
      for (let cy = 0; cy < 83; cy++) {
        if (at(cx, cy) === null) continue;
        for (const other of [at(cx + 2, cy), at(cx, cy + 2)]) {
          if (other === null) continue;
          const step = Math.abs(other - at(cx, cy)) / Math.abs(full - paper);
          if (step > patch.step)
            patch = { step: +step.toFixed(3), stroke: own + 1, at: [cx * 12, cy * 12] };
        }
      }
  });
  return {
    ...worst,
    patch,
    source: glyph.glyphSource,
    tier: root.dataset.tierActive,
    read: all.length,
    ink: +(Math.abs(mean(all) - paper) / Math.abs(full - paper)).toFixed(3),
  };
}

describe('the character at rest', () => {
  // Measured 2026-12-17: the repaired character 0.14 at most, the old one 0.34 at least.
  const BREAK = 0.2;
  // The corner of 匕 in 傾, left as bare body: 0.22 by day and 0.33 in gold; turned through: 0.13 and 0.23.
  const PATCH = { '': 0.17, yoru: 0.28 };
  for (const look of ['', 'yoru'])
    it.each(['運', '傾', '一', '鬱'])(
      `%s in the ${look || 'day'} look: no stroke breaks across`,
      async (char) => {
        await onPage({ kind: 'kanji', id: char, look }, async (page) => {
          await page.waitForSelector('#sheet .sp-root[data-tier-active="lbm-still"]');
          // a string, so that the test runner leaves the page's own import alone
          await page.evaluate(
            `Promise.all([import('/corridor-ink.js'), import('/modules/stroke-player.mjs')]).then(
              ([INK, player]) => { window.__BRUSH = { INK, player }; })`,
          );
          const found = await page.evaluate(worstBreak, { char, bare: false });
          const control = await page.evaluate(worstBreak, { char, bare: true });
          expect(control.jump).toBeGreaterThan(BREAK);
          expect(found.read).toBeGreaterThan(40);
          expect(found.jump).toBeLessThan(BREAK);
          expect(found.patch.step).toBeLessThan(PATCH[look]);
        });
      },
      60000,
    );

  it("leaves the living brush's texture as it was, call for call", async () => {
    const INK = await import('../prototypes/corridor/corridor-ink.js');
    const strokes = INK.strokesFromKanjiVG([
      'M10 50C40 46 70 46 99 50',
      'M20 12C30 20 34 28 35 36',
      'M50 10L50 99C50 99 48 90 40 84',
    ]);
    const calls = (...args) => {
      const said = [];
      const pen = new Proxy(
        {},
        {
          get:
            (_, name) =>
            (...a) => {
              said.push([name, ...a.map((v) => v?.outline ?? v)]);
            },
          set: (_, name, v) => said.push([`${String(name)}=`, v]) > 0,
        },
      );
      const before = [globalThis.document, globalThis.Path2D];
      globalThis.document = { createElement: () => ({ getContext: () => pen }) };
      globalThis.Path2D = class {
        constructor(outline) {
          this.outline = outline;
        }
      };
      try {
        INK.buildSpriteCanvas(...args);
      } finally {
        [globalThis.document, globalThis.Path2D] = before;
      }
      return createHash('sha256').update(JSON.stringify(said)).digest('hex').slice(0, 16);
    };
    expect([
      calls(strokes[0], 7, 1024),
      calls(strokes[1], 984, 1024),
      calls(strokes[2], 1961, 800),
      calls(strokes[0], 123456789, 800),
    ]).toEqual(['29562756d2fed784', '590490063ba70a75', 'c8004b39c3d68b48', '6b4de29b3028fe65']);
    expect(calls(strokes[0], 7, 1024, { still: true })).not.toBe('29562756d2fed784');
  });
});

describe('the writing ends in the character at rest', () => {
  /** A player on the open page with the real still painter and a brush the test drives: `finish` is the engine's own
   * last word. */
  const mount = (page) =>
    page.evaluate(
      `(async () => {
        const [INK, player] = await Promise.all([
          import('/corridor-ink.js'), import('/modules/stroke-player.mjs')]);
        const box = document.createElement('div');
        box.id = 'settle-box';
        box.style.cssText = 'position:fixed;left:0;top:0;width:300px;z-index:99999';
        document.body.append(box);
        const brush = {
          ...INK,
          paintStillFor: (...args) => {
            if (window.__noStill) throw new Error('no still');
            INK.paintStillFor(...args);
          },
          startInk: async (canvas, spec) => {
            const write = () => spec.onPhase('writing');
            window.__finish = () => spec.onPhase('done');
            write();
            return { kind: 'test', setSpeed() {}, pause() {}, resume() {}, stop() {}, rewrite: write };
          },
        };
        window.__box = player.mountStrokePlayer(box, { char: '運', tier: 'lbm', inkModule: brush });
        await window.__box.ready;
        window.__box.play();
      })()`,
    );
  const ready = (page) =>
    page.waitForFunction(
      () => document.querySelector('#settle-box .sp-root')?.dataset.tierActive === 'lbm',
    );
  const finish = (page) => page.evaluate(() => window.__finish());
  const stands = (page) =>
    page.evaluate(() => {
      const rect = (n) => {
        const { x, y, width, height } = n.getBoundingClientRect();
        return [x, y, width, height].map(Math.round).join(' ');
      };
      const stills = [...document.querySelectorAll('#settle-box .sp-ink-settled')];
      const ink = [...document.querySelectorAll('#settle-box .sp-ink-canvas')];
      return {
        stills: stills.length,
        ink: ink.length,
        samePlace: stills.length === 1 && ink.length === 1 && rect(stills[0]) === rect(ink[0]),
        above: !!stills[0] && stills[0].previousElementSibling === ink[0],
        opacity: stills[0] ? Number(getComputedStyle(stills[0]).opacity) : null,
        tier: document.querySelector('#settle-box .sp-root').dataset.tierActive,
      };
    });
  const withBrush = (use) =>
    onPage({ kind: 'kanji', id: '傾' }, async (page) => {
      await mount(page);
      await ready(page);
      await use(page);
    });

  it(
    'comes up over the last frame, in its place and size, and keeps both when the box changes',
    () =>
      withBrush(async (page) => {
        expect(await stands(page)).toMatchObject({ stills: 0, ink: 1 });
        await finish(page);
        const early = await stands(page);
        expect(early).toMatchObject({ stills: 1, ink: 1, samePlace: true, above: true });
        expect(early.opacity).toBeLessThan(0.9);
        await page.waitForTimeout(750);
        expect((await stands(page)).opacity).toBe(1);
        await page.evaluate(() => {
          document.getElementById('settle-box').style.width = '190px';
        });
        expect(await stands(page)).toMatchObject({ stills: 1, samePlace: true });
      }),
    60000,
  );

  it(
    'is gone the moment the brush writes again, and one stands after two quick plays',
    () =>
      withBrush(async (page) => {
        await finish(page);
        await page.evaluate(() => window.__box.replay());
        expect(await stands(page)).toMatchObject({ stills: 0, ink: 1 });
        await finish(page);
        await page.evaluate(() => {
          window.__box.play();
          window.__box.play();
        });
        expect((await stands(page)).stills).toBe(0);
        await finish(page);
        await finish(page);
        expect(await stands(page)).toMatchObject({ stills: 1, ink: 1, samePlace: true });
      }),
    60000,
  );

  it(
    'leaves with a step, with another kanji, and with Reduce Motion',
    () =>
      withBrush(async (page) => {
        await finish(page);
        await page.evaluate(() => window.__box.stepPrev());
        expect(await stands(page)).toMatchObject({ stills: 0, ink: 0, tier: 'svg' });
        await page.evaluate(() => window.__box.setKanji('傾', true));
        await ready(page);
        await finish(page);
        expect((await stands(page)).stills).toBe(1);
        await page.evaluate(() => window.__box.setKanji('一', true));
        await ready(page);
        expect((await stands(page)).stills).toBe(0);
        await finish(page);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForFunction(
          () => document.querySelector('#settle-box .sp-root').dataset.tierActive === 'lbm-still',
        );
        expect(await stands(page)).toMatchObject({ stills: 0, ink: 1 });
      }),
    60000,
  );

  it(
    'leaves the last frame standing, and throws nothing, when the still cannot be painted',
    () =>
      withBrush(async (page) => {
        await page.evaluate(() => {
          window.__noStill = true;
        });
        await finish(page);
        expect(await stands(page)).toMatchObject({ stills: 0, ink: 1, tier: 'lbm' });
      }),
    60000,
  );

  /** Runs in the page: the plate on top, read at a bare corner and at its fullest ink. */
  const plate = () => {
    const top = [...document.querySelectorAll('#sheet .sp-stage canvas')].at(-1);
    const copy = document.createElement('canvas');
    copy.width = copy.height = 200;
    const pen = copy.getContext('2d');
    pen.drawImage(top, 0, 0, 200, 200);
    const px = pen.getImageData(0, 0, 200, 200).data;
    const light = [];
    for (let i = 0; i < px.length; i += 4)
      light.push(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]);
    const ground = light[200 * 8 + 8];
    return {
      ground: ground > 128 ? 'light' : 'dark',
      ink: light.some((v) => Math.abs(v - ground) > 90),
      stills: document.querySelectorAll('#sheet .sp-ink-settled').length,
      tier: document.querySelector('#sheet .sp-root').dataset.tierActive,
    };
  };
  const wear = async (page, seal) => {
    await page.locator('#bunki-look-seal').click();
    await page.locator('.world-stone', { hasText: seal }).click();
  };

  it(
    'takes the ink and the ground of another look, at rest and after the writing',
    () =>
      onPage({ kind: 'kanji', id: '傾' }, async (page) => {
        const rest = () =>
          page.waitForSelector(
            '#sheet .sp-root[data-tier-active="lbm-still"] canvas.sp-ink-canvas',
          );
        await rest();
        expect(await page.evaluate(plate)).toMatchObject({ ground: 'light', ink: true });
        await wear(page, '金');
        await page.waitForFunction(() => document.documentElement.dataset.theme === 'yoru');
        await rest();
        expect(await page.evaluate(plate)).toMatchObject({ ground: 'dark', ink: true });
        await page.locator('#sheet [data-sp-act="speed"]').click();
        await page.locator('#sheet [data-sp-act="replay"]').click();
        // the replay is paced by the processor: a loaded runner took over 45 s (16× slowed, 48 s)
        await page.waitForSelector('#sheet .sp-ink-settled', { timeout: 120000 });
        await page.waitForTimeout(700);
        expect(await page.evaluate(plate)).toMatchObject({ ground: 'dark', ink: true, stills: 1 });
        await wear(page, '藍');
        await page.waitForFunction(() => !document.documentElement.dataset.theme);
        await rest();
        expect(await page.evaluate(plate)).toMatchObject({ ground: 'light', ink: true, stills: 0 });
      }),
    180000,
  );
});

describe('the writing room ends in the character at rest', () => {
  const inRoom = ({ width, height, look = '', reduced = false }, use) =>
    onPage({ kind: 'kanji', id: '運', width, height, look }, async (page) => {
      if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.evaluate(() => window.localStorage.setItem('kairo-stroke-speed-v1', '2.2'));
      await page.locator('#strokes-door').click();
      await page.waitForSelector(`#stroke-page[data-living="${reduced ? 'still' : 'on'}"]`);
      await use(page);
    });
  const written = (page) =>
    page.waitForFunction(
      () =>
        document.querySelectorAll('.stroke-nums-lift .stroke-guide path:not(.is-written)')
          .length === 0,
      null,
      { timeout: 45000 },
    );
  const stands = (page) =>
    page.evaluate(() => {
      const rect = (n) => {
        const { x, y, width, height } = n.getBoundingClientRect();
        return [x, y, width, height].map(Math.round).join(' ');
      };
      const [ink, ...over] = document.querySelectorAll('#stroke-page .stroke-stage canvas');
      return {
        over: over.length,
        samePlace: over.length === 1 && rect(over[0]) === rect(ink),
        opacity: over[0] ? Number(getComputedStyle(over[0]).opacity) : null,
      };
    });
  /** The stage as it is seen, with the still and with the brush's last frame bare: how much of the finished character lies
   * inside the wet ink (which spreads past the outline, so never the other way round), how far the paper beside them
   * differs, and how far the ink. */
  const jump = async (page) => {
    const clip = await page.locator('#stroke-page .stroke-stage').boundingBox();
    const seen = async (visibility) => {
      await page.evaluate((v) => {
        const still = document.querySelectorAll('#stroke-page .stroke-stage canvas')[1];
        if (still) still.style.visibility = v;
      }, visibility);
      return (await page.screenshot({ clip })).toString('base64');
    };
    const pair = [await seen('hidden'), await seen('visible')];
    const lab = await browser.newPage();
    try {
      return await lab.evaluate(async (pair) => {
        const light = async (png) => {
          const img = new window.Image();
          img.src = `data:image/png;base64,${png}`;
          await img.decode();
          const copy = document.createElement('canvas');
          copy.width = copy.height = 300;
          const pen = copy.getContext('2d');
          pen.drawImage(img, 0, 0, 300, 300);
          const px = pen.getImageData(0, 0, 300, 300).data;
          return Array.from(
            { length: 90000 },
            (_, i) => 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2],
          );
        };
        const [brush, still] = [await light(pair[0]), await light(pair[1])];
        const paper = brush.slice(300 * 6 + 30, 300 * 6 + 60).reduce((a, b) => a + b) / 30;
        let both = 0,
          rest = 0,
          off = 0,
          bare = 0;
        const depth = [0, 0];
        for (let i = 0; i < 90000; i++) {
          const a = Math.abs(brush[i] - paper) > 50,
            b = Math.abs(still[i] - paper) > 50;
          if (b) rest += 1;
          if (!a && !b) {
            bare += 1;
            off += Math.abs(brush[i] - still[i]);
          }
          if (a && b) {
            both += 1;
            depth[0] += Math.abs(brush[i] - paper);
            depth[1] += Math.abs(still[i] - paper);
          }
        }
        return {
          ground: paper > 128 ? 'light' : 'dark',
          ink: both / 90000,
          inside: both / rest,
          paperOff: off / bare,
          depthOff: Math.abs(depth[0] - depth[1]) / both,
        };
      }, pair);
    } finally {
      await lab.close();
    }
  };

  for (const [width, height] of [
    [1728, 1080],
    [390, 844],
  ])
    for (const look of ['', 'yoru'])
      it(
        `at ${width} in the ${look || 'day'} look: over the last frame, with no jump`,
        () =>
          inRoom({ width, height, look }, async (page) => {
            expect((await stands(page)).over).toBe(0);
            await written(page);
            await page.waitForSelector('#stroke-page .sp-ink-settled');
            await page.waitForTimeout(750);
            expect(await stands(page)).toEqual({ over: 1, samePlace: true, opacity: 1 });
            const seen = await jump(page);
            expect(seen.ground).toBe(look ? 'dark' : 'light');
            expect(seen.ink).toBeGreaterThan(0.03);
            expect(seen.inside).toBeGreaterThan(0.97);
            // The dark paper's light fibres come out a little differently in the brush's GPU frame and the still's 2D
            // paint: 1.2 to 1.6 on an idle Mac, 2.1 to 2.4 on a busy one and on the Linux runner. Day paper: 1.0 to 1.3.
            expect(seen.paperOff).toBeLessThan(look ? 3 : 2);
            // The still has one tone; the gold the brush lays varies by 25 from one writing to the next.
            expect(seen.depthOff).toBeLessThan(45);
          }),
        90000,
      );

  it(
    'takes another look inside the room: written again in it, and at rest in it',
    () =>
      inRoom({ width: 390, height: 844 }, async (page) => {
        await page.waitForSelector('#stroke-page .sp-ink-settled', { timeout: 45000 });
        await page.locator('#stroke-world-seal').click();
        await page.locator('.world-stone', { hasText: '金' }).click();
        await page.waitForFunction(() => document.documentElement.dataset.theme === 'yoru');
        await page.waitForFunction(() => !document.querySelector('#stroke-page .sp-ink-settled'));
        await page.waitForSelector('#stroke-page .sp-ink-settled', { timeout: 45000 });
        await page.waitForTimeout(750);
        expect(await stands(page)).toEqual({ over: 1, samePlace: true, opacity: 1 });
        const seen = await jump(page);
        expect(seen.ground).toBe('dark');
        expect(seen.inside).toBeGreaterThan(0.97);
        // dark paper: see the limit above
        expect(seen.paperOff).toBeLessThan(3);
      }),
    120000,
  );

  it(
    'writes again at a touch on the finished character, and ends on one again',
    () =>
      inRoom({ width: 390, height: 844 }, async (page) => {
        await page.waitForSelector('#stroke-page .sp-ink-settled', { timeout: 45000 });
        await page.locator('#stroke-page .stroke-stage').click();
        expect((await stands(page)).over).toBe(0);
        expect(
          await page.locator('.stroke-nums-lift .stroke-guide path:not(.is-written)').count(),
        ).toBeGreaterThan(0);
        await page.waitForSelector('#stroke-page .sp-ink-settled', { timeout: 45000 });
        expect(await stands(page)).toMatchObject({ over: 1, samePlace: true });
      }),
    120000,
  );

  it(
    'shows the finished character at once, with no brush and no fade, under Reduce Motion',
    () =>
      inRoom({ width: 390, height: 844, reduced: true }, async (page) => {
        expect(await stands(page)).toEqual({ over: 0, samePlace: false, opacity: null });
        const seen = await jump(page);
        expect(seen).toMatchObject({ ground: 'light', inside: 1 });
        expect(seen.ink).toBeGreaterThan(0.03);
      }),
    60000,
  );
});
