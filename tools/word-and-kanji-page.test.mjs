/* global document, getComputedStyle, NodeFilter, window */
/** The word page and the kanji page as a reader meets them, in the running app (John, 2026-12-16: pages that looked broken
 * although their tests passed).
 *   1  the tag that leads back out never lies over the page's words or controls, at five widths, and still leads out;
 *   2  the word page asks how well you know the word once, and the one answer is kept in both records;
 *   3  nothing on either page is written in the words of the people who build it;
 *   4  the kanji page draws its character once, and stands in one order: brush, readings, meaning, parts, words. */
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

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

/** Runs `use` on the named page, opened on a clean record. */
async function onPage({ kind, id, width = 1440, height = 900, lang = 'bi' }, use) {
  const context = await browser.newContext({ viewport: { width, height } });
  const errors = [];
  try {
    await context.addInitScript(
      ([lang]) => {
        if (!window.location.origin.startsWith('http')) return;
        window.localStorage.setItem('kairo-ui-lang', lang);
        window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
      },
      [lang],
    );
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(`${origin}/index.html`, { waitUntil: 'domcontentloaded' });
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
          // pressed at its own middle, as a hand presses it
          await page.locator('#sheet > .scale-thread [data-scale-out]').click();
          await page.waitForFunction(() => !document.getElementById('sheet'));
        });
      },
      60000,
    );
  }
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

describe('the strip on a phone', () => {
  /** Runs in the page: the step you are on, whether a finger at its middle reaches it, and where the first seal starts. */
  const strip = () => {
    const rail = document.querySelector('#sheet > .scale-thread');
    const now = rail.querySelector('[aria-current="step"]');
    const r = now.getBoundingClientRect();
    const seen = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const sheet = document.getElementById('sheet');
    const seals = [...document.querySelectorAll('button, a')]
      .filter((n) => !n.closest('.scale-thread') && !sheet.contains(n) && n.checkVisibility())
      .map((n) => n.getBoundingClientRect())
      .filter((q) => q.width && q.top < r.bottom && q.bottom > r.top);
    const steps = [...rail.children].map((n) => n.getBoundingClientRect().width);
    return {
      step: now.textContent.trim(),
      free: !!seen && now.contains(seen),
      clear: seals.every((q) => r.right <= q.left),
      seals: seals.length,
      steps: steps.length,
      end: rail.getBoundingClientRect().left + rail.clientLeft + rail.clientWidth,
      firstSeal: Math.min(...seals.map((q) => q.left)),
    };
  };
  it.each([390, 320])(
    'at %i px the word and then its kanji stand clear of the seals',
    async (width) => {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      try {
        await context.addInitScript(() =>
          window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1'),
        );
        const page = await context.newPage();
        await page.goto(
          `${origin}/index.html?read=bunki-read-n2-japan-us-chip-fab&word=${encodeURIComponent('運営')}`,
        );
        await page.waitForSelector('#sheet [data-word-sheet-footer]', { timeout: 30000 });
        await page.waitForTimeout(1500);
        const word = await page.evaluate(strip);
        expect(word).toMatchObject({ step: '運営', free: true, clear: true });
        expect(word.seals).toBeGreaterThan(0);
        expect(word.end).toBeLessThanOrEqual(word.firstSeal);
        await page.locator('#sheet .entry-rows .entry-row').first().click();
        await page.waitForSelector('#sheet .kj-hero .sp-stage svg', { timeout: 30000 });
        await page.waitForTimeout(1500);
        expect(await page.evaluate(strip)).toMatchObject({ step: '運', free: true, clear: true });
      } finally {
        await context.close();
      }
    },
    90000,
  );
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
