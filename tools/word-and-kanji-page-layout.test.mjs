/* global document, getComputedStyle, MutationObserver, performance, setTimeout, window */
/** Where things stand on the word page and the kanji page (see word-and-kanji-page.test.mjs): the kanji page draws its
 * character once and stands in one order: brush, readings, meaning, parts, words; the strip on a phone; the page built
 * before the tap; the slip that asks where a held word goes; the two pages as one place. */
import { describe, expect, it } from 'vitest';

import { browser, onPage, origin } from './word-and-kanji-page.mjs';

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
