/* global document, getComputedStyle, NodeFilter, performance, setTimeout, window */
/** The word page and the kanji page as a reader meets them, in the running app (2026-12-16: pages that looked broken
 * although their tests passed). Since 2027-01-01 in three files, so that they can run side by side; what they share is in
 * word-and-kanji-page.mjs. Here:
 *   1  the tag that leads back out never lies over the page's words or controls, at five widths, and still leads out;
 *   2  the word page asks how well you know the word once, and the one answer is kept in both records;
 *   3  nothing on either page is written in the words of the people who build it;
 *   4  a tapped word is its own: in the app as the production builder assembles it, on a word page with its examples, a
 *      kanji page and an article, at 1728 and 390, the centre of every glyph of a word lands on that word and no other.
 * word-and-kanji-page-layout.test.mjs holds where things stand, word-and-kanji-page-brush.test.mjs the written character. */
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';
import { MIME, browser, onPage, origin } from './word-and-kanji-page.mjs';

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
