/* global CSS, NodeFilter, document, getComputedStyle, requestAnimationFrame, window */
/**
 * DESIGN-LAW §4, rules 1, 3 and 5. Walk the same live entries as section 4 of
 * verify-canonical-sheets.test.mjs. Keep measuring after a design failure so
 * the builder gets the complete list, including text deep inside open folds.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createKanjiPartsIndex } from '../prototypes/corridor/modules/kanji-parts.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const CORRIDOR = join(REPO, 'prototypes/corridor');
const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];
const LOOKS = [
  { theme: 'hokusai', colorScheme: 'light' },
  { theme: 'yoru', colorScheme: 'dark' },
];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

function startCorridorServer() {
  const compiled = new Map(
    buildCorridorModules(REPO).map((entry) => [entry.path.replace(/^\/+/, ''), entry.bytes]),
  );
  compiled.set(
    'build-identity.json',
    JSON.stringify({ schemaVersion: 1, product: 'KAIRO', files: [] }),
  );
  return new Promise((resolvePromise, reject) => {
    const server = createServer((req, res) => {
      try {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
        const fullPath = resolve(CORRIDOR, rel);
        if (!fullPath.startsWith(CORRIDOR + sep) || (!compiled.has(rel) && !existsSync(fullPath))) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const bytes = compiled.get(rel) ?? readFileSync(fullPath);
        res.writeHead(200, {
          'Content-Type': MIME[extname(fullPath)] || 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        res.end(bytes);
      } catch {
        res.writeHead(500);
        res.end('Read error');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolvePromise({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function openCorridorPage(context, baseUrl, theme, errors) {
  await context.route('**/*', (route) => {
    const url = route.request().url();
    return url.startsWith(baseUrl + '/') || /^(data|blob|about):/.test(url)
      ? route.continue()
      : route.abort();
  });
  await context.addInitScript(
    ({ origin, theme }) => {
      if (window.location.origin !== origin) return;
      window.localStorage.setItem('kairo-theme', theme);
      window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
    },
    { origin: baseUrl, theme },
  );

  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__BUNKI_OPEN_ENTRY && !!window.__BUNKI_STUDY_BRIDGE__);
  await page.waitForFunction(
    () =>
      window.__BUNKI_OPEN_ENTRY.has('kanji', '織') && window.__BUNKI_OPEN_ENTRY.has('word', '会う'),
  );
  return page;
}

async function navigateToWordsRoom(page) {
  await page.waitForSelector('#tab-words, #tab-dictionary, #enter-shelf');
  const directTab = page.locator('#tab-words, #tab-dictionary').first();
  if (!(await directTab.isVisible())) {
    const enterBtn = page.locator('#enter-shelf');
    if (await enterBtn.isVisible()) await enterBtn.click();
    await directTab.waitFor();
  }
  await directTab.click();
  await page.waitForSelector('#nav-search-input');
}

async function openWordFromEncounters(page) {
  await page.evaluate(() => {
    const bridge = window.__BUNKI_STUDY_BRIDGE__.getBridge();
    for (const [index, kind] of ['lookup', 'unsure'].entries()) {
      bridge.addCapture({
        id: `cap-${index + 1}`,
        ts: 1765200001000 + index * 1000,
        kind,
        surface: '会う',
        lemma: '会う',
        reading: 'あう',
        contextTaskKey: 'passage:demo-1',
        contextSentence: '友達と駅で会う約束をした。',
      });
    }
    bridge.intentJournal.setDrafts([
      {
        draftId: 'draft-ready-1',
        word: '邂逅',
        reading: 'かいこう',
        meaning: 'chance encounter',
        sentenceJa: '思わぬ邂逅に胸が躍った。',
        status: 'ready',
      },
    ]);
  });
  await navigateToWordsRoom(page);
  await page.waitForSelector('[data-words-inbox="true"]');
  await page.click('#words-tab-drafts');
  await page.waitForSelector('[data-words-drafts-list="true"]');
  await page.click('#words-tab-encounters');
  await page.locator('.ws-inbox-word-btn', { hasText: '会う' }).first().click();
  await page.waitForSelector('#sheet [data-word-sheet-footer="true"]');
  await page.waitForSelector('#sheet [data-official-iji-dokun="word"]');
  // The dictionary and examples arrive independently and can replace the whole sheet.
  await page.waitForSelector('#sheet .dictionary-senses');
  await page.waitForSelector('#sheet details.more-examples');
}

async function openAllFolds(page, entry) {
  const kind = entry === '会う' ? 'word' : 'kanji';
  const selector = `#sheet[data-node="${kind}:${entry}"]`;
  const sheet = page.locator(selector);
  if (kind === 'kanji') {
    await sheet.locator(`.canonical-kanji-sheet[data-canonical-kanji-sheet="${entry}"]`).waitFor();
    await sheet.locator('#kanji-books').waitFor();
  }
  if (entry === '丐') {
    await sheet.locator('#sheet-take:enabled').waitFor({ state: 'attached' });
    await sheet.locator('[data-kanji-stroke-missing="true"]').waitFor();
  }
  if (entry === '開') {
    await sheet.locator('[data-official-iji-dokun="kanji"]').waitFor();
  }
  await sheet.locator('details.entry-sources').waitFor();
  // Reacquire on a late enrichment render. Set open directly so no control
  // inside a summary, a Japanese lookup or an audio button is ever pressed.
  // Keep polling synchronous: waitForFunction treats a Promise as truthy.
  const openAndCheckFolds = (selector) => {
    const sheet = document.querySelector(selector);
    if (!sheet) return false;
    for (const fold of sheet.querySelectorAll('details:not([open])')) fold.open = true;
    // flyWord hides the real headline while its copy travels. Prose also
    // acquires keyboard controls asynchronously when readings arrive.
    if (
      document.querySelector('.cut-word') ||
      sheet.querySelector('[data-lookup-readings-pending][aria-busy="true"]')
    )
      return false;
    return sheet.isConnected && !sheet.querySelector('details:not([open])');
  };
  await page.waitForFunction(openAndCheckFolds, selector);
  await page.evaluate(async () => {
    await new Promise((done) => requestAnimationFrame(done));
    await document.fonts.ready;
  });
  // Enrichment can replace the sheet while the fonts load.
  await page.waitForFunction(openAndCheckFolds, selector);
  if (entry === '開') {
    await sheet.locator('.kj-stroke-player-mount svg').waitFor();
    await sheet
      .locator('.kj-stroke-player-mount .sp-counter', { hasText: /\d+\s*\/\s*\d+/ })
      .waitFor();
    await sheet.locator('.kj-stroke-player-mount').evaluate((player) => {
      player.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
  }
  return sheet;
}

// The shelf uses edition IDs from kanji-parts, while the source data uses
// dictionary reference keys. Locators (including SKIP codes) are learner text.
function dictionaryIds() {
  const file = join(CORRIDOR, 'data/share_alike/kanji-indexes.json');
  const kanjiIndexes = JSON.parse(readFileSync(file, 'utf8'));
  const index = createKanjiPartsIndex({ kanjiIndexes });
  const editions = new Set();
  for (const ch of Object.keys(kanjiIndexes.entries)) {
    for (const { edition } of index.getDictionaryIndexEntries(ch)) editions.add(edition);
  }
  if (!editions.size) throw new Error('Missing dictionary edition IDs in kanji index');
  return [...editions, ...kanjiIndexes.allowlist.dictionaryReferences];
}

// Runs in the page. In Corridor the canonical Kanji body, Word sections,
// Sources and sticky footer are siblings under #sheet. Its two navigation
// rows are shared chrome. Keep every control in the remaining content.
function measureSheet(sheet, { entry, ids }) {
  const chrome = '#sheet > [data-bar="sheet"], #sheet > nav[data-drift-chrome]';
  const controls =
    'button, a[href], summary, [role="button"], [role="tab"], [tabindex]:not([tabindex="-1"])';
  const han = /\p{Script=Han}/u;
  const registry = new Set(ids);
  const checkedLabels = new Set();
  const heading = sheet.querySelector(entry === '会う' ? 'h2.headword' : '.kj-glyph.hero-glyph');
  const books = sheet.querySelector('#kanji-books');
  const path = (el) => {
    const parts = [];
    for (let n = el; n && n !== sheet && parts.length < 4; n = n.parentElement) {
      if (n.id) {
        parts.unshift('#' + CSS.escape(n.id));
        break;
      }
      const cls = n.classList[0] ? '.' + CSS.escape(n.classList[0]) : '';
      const peers = [...n.parentElement.children].filter((p) => p.localName === n.localName);
      const index = peers.length > 1 ? `:nth-of-type(${peers.indexOf(n) + 1})` : '';
      parts.unshift(n.localName + cls + index);
    }
    return parts.join(' > ');
  };

  // Include rendered text anywhere in the scrollable sheet. A small span
  // inside a large button must be measured at the span's own font size.
  const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const own = new Map();
  const visible = [];
  const keys = new Set();
  const bookNumbers = [];
  const neighbors = [];
  const primary = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.data.trim();
    const el = node.parentElement;
    if (!text || el.closest(chrome)) continue;
    // display:contents has no box of its own, but can still render text.
    let box = el;
    while (box !== sheet && getComputedStyle(box).display === 'contents') box = box.parentElement;
    if (!box.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    if (getComputedStyle(el).visibility !== 'visible') continue;
    range.selectNodeContents(node);
    if (![...range.getClientRects()].some((r) => r.width > 0 && r.height > 0)) continue;

    visible.push(text);
    for (const line of text.split('\n')) {
      const label = line.trim();
      if (registry.has(label)) keys.add(label);
    }
    // A label may be split over inline markup or a <wbr>. Read each ancestor once.
    for (let label = el; label && label !== sheet; label = label.parentElement) {
      if (checkedLabels.has(label)) break;
      checkedLabels.add(label);
      const rendered = label.innerText?.trim();
      if (registry.has(rendered)) keys.add(rendered);
    }
    if (books?.contains(el)) {
      const digits = text.match(/\d+/g) || [];
      bookNumbers.push(...digits);
      if (el.closest('#kanji-kkld-prev, #kanji-kkld-next')) neighbors.push(...digits);
    }
    if (heading?.contains(el) && (text.includes(entry) || entry.includes(text))) {
      primary.push(parseFloat(getComputedStyle(el).fontSize));
    }
    if (!own.has(el)) own.set(el, []);
    own.get(el).push(text);
  }

  const undersized = [];
  for (const [el, fragments] of own) {
    const text = fragments.join(' ');
    const control = el.closest(controls);
    if (!han.test(text) || !control || !sheet.contains(control)) continue;
    const px = parseFloat(getComputedStyle(el).fontSize);
    if (!(px >= 18)) undersized.push(`${path(el)}  ${px}px  ${JSON.stringify(text)}`);
  }
  return {
    theme: document.documentElement.dataset.theme,
    title: heading?.innerText.trim(),
    primaryPx: primary.length ? Math.min(...primary) : 0,
    undersized,
    keys: [...keys],
    noteScope: /\bNote\s+scope\s*:/i.test(visible.join(' ')),
    closed: [...sheet.querySelectorAll('details:not([open])')].map(path),
    // innerText preserves "8+4" when Japanese lookup splits it into three
    // nodes. Count numbers per node because adjacent buttons can read "28352836".
    shelf: books?.innerText,
    bookNumbers,
    neighbors,
  };
}

// Get the actual entry numbers independently of both the labels and the
// current markup. Edition years, stroke counts and unrelated indexes can repeat.
function kodanshaNumbers() {
  const file = join(CORRIDOR, 'data/share_alike/kanji-indexes.json');
  const refs = JSON.parse(readFileSync(file, 'utf8')).entries['開'].dictionaryReferences;
  const numbers = [refs.halpern_kkld, refs.halpern_kkld_2ed, refs.kodansha_compact].map(String);
  if (numbers.some((number) => !/^\d+$/.test(number))) {
    throw new Error('Missing Kodansha reference for 開 in kanji-indexes.json');
  }
  return numbers;
}

function repeatedKodanshaNumbers(printed, neighbors, references) {
  const candidates = new Set([...references, ...neighbors]);
  return [...candidates].flatMap((number) => {
    const count = printed.filter((token) => token === number).length;
    return count > 1 ? [`#${number} printed ${count} times`] : [];
  });
}

// Runs in Chromium. Use computed CSS colors, retaining the fractional alpha
// of rgba() until after composition. Canvas converts newer CSS color spaces
// (e.g. an oklab color-mix) to sRGB without sampling a screenshot.
function measureCounter(counter) {
  function rgba(css) {
    const rgb = /^rgba?\(([^)]+)\)$/.exec(css);
    if (rgb) {
      const [r, g, b, a = 1] = rgb[1].split(/[ ,/]+/).map(Number);
      return [r, g, b, a];
    }
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  }

  function over(top, bottom, opacity) {
    const remaining = (1 - top[3]) * bottom[3];
    const alpha = top[3] + remaining;
    if (!alpha) return [0, 0, 0, 0];
    const mix = (i) => (top[i] * top[3] + bottom[i] * remaining) / alpha;
    return [mix(0), mix(1), mix(2), alpha * opacity];
  }

  function luminance([r, g, b]) {
    const linear = (channel) => {
      const c = channel / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  }

  const color = getComputedStyle(counter).color;
  let ink = rgba(color);
  let paper = [0, 0, 0, 0];
  for (let el = counter; el; el = el.parentElement) {
    const style = getComputedStyle(el);
    const layer = rgba(style.backgroundColor);
    ink = over(ink, layer, Number(style.opacity));
    paper = over(paper, layer, Number(style.opacity));
    if (paper[3] === 1) break;
  }
  if (paper[3] !== 1) throw new Error('No opaque background behind the stroke counter');
  const fg = luminance(ink);
  const bg = luminance(paper);
  return {
    text: counter.innerText.trim(),
    color,
    background: paper.slice(0, 3),
    ratio: (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05),
  };
}

describe('DESIGN-LAW §4 — live Kanji and Word sheets', () => {
  let server;
  let baseUrl;
  let browser;
  let references;
  let ids;

  beforeAll(async () => {
    references = kodanshaNumbers();
    ids = dictionaryIds();
    ({ server, baseUrl } = await startCorridorServer());
    browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  }, 120000);

  afterAll(async () => {
    try {
      await browser?.close();
    } finally {
      if (server) await new Promise((done) => server.close(done));
    }
  }, 60000);

  for (const viewport of VIEWPORTS) {
    for (const { theme, colorScheme } of LOOKS) {
      const variant = `${viewport.width}x${viewport.height} ${theme}`;

      async function walk(run) {
        const context = await browser.newContext({
          viewport,
          deviceScaleFactor: viewport.width === 390 ? 2 : 1,
          locale: 'en-US',
          colorScheme,
        });
        const errors = [];
        try {
          const page = await openCorridorPage(context, baseUrl, theme, errors);
          await run(page);
        } finally {
          await context.close();
          expect.soft(errors, `${variant} page and console errors`).toEqual([]);
        }
      }

      async function checkSheet(page, entry) {
        const label = `${entry === '会う' ? 'Word' : 'Kanji'} ${entry} ${variant}`;
        const sheet = await openAllFolds(page, entry);
        const m = await sheet.evaluate(measureSheet, { entry, ids });
        expect.soft(m.theme, `${label} active look`).toBe(theme === 'yoru' ? 'yoru' : '');
        expect.soft(m.closed, `${label} unopened folds`).toEqual([]);
        expect.soft(m.title, `${label} visible headline`).toContain(entry);
        expect.soft(m.primaryPx, `${label} primary text (px)`).toBeGreaterThanOrEqual(28);

        const offenders = m.undersized.map((line) => `${label}  ${line}`);
        expect
          .soft(offenders.length, [`${label} interactive Han below 18px`, ...offenders].join('\n'))
          .toBe(0);
        expect.soft(m.keys, `${label} visible bare identifiers`).toEqual([]);
        expect.soft(m.noteScope, `${label} exposed “Note scope:” field`).toBe(false);

        if (entry === '開') {
          const breakdowns = m.shelf.match(/radical\s+\S+\s*·\s*\d+\+\d+/gi) || [];
          expect
            .soft(breakdowns.length, `${label} Books & Dictionaries radical breakdowns`)
            .toBeLessThanOrEqual(1);
          const repeats = repeatedKodanshaNumbers(m.bookNumbers, m.neighbors, references);
          expect
            .soft(repeats, `${label} repeated Kodansha entries in Books & Dictionaries`)
            .toEqual([]);
          if (theme === 'yoru') {
            const counter = await sheet
              .locator('.kj-stroke-player-mount .sp-counter')
              .evaluate(measureCounter);
            const detail = `${counter.text} in ${counter.color} on rgb(${counter.background.join(', ')})`;
            expect
              .soft(counter.ratio, `${label} stroke counter ${detail}`)
              .toBeGreaterThanOrEqual(4.5);
          }
        }
      }

      it(`Kanji 丐 from first visit and 開 from Words search · ${variant}`, async () => {
        await walk(async (page) => {
          await page.evaluate(() => window.__BUNKI_OPEN_ENTRY.open('kanji', '丐'));
          await checkSheet(page, '丐');
          await page.click('#sheet-back');
          await navigateToWordsRoom(page);
          await page.fill('#nav-search-input', '開');
          await page.locator('.nav-search-row', { hasText: '開' }).first().click();
          await checkSheet(page, '開');
        });
      }, 180000);

      it(`Word 会う through Words → Drafts → Reading Encounters · ${variant}`, async () => {
        await walk(async (page) => {
          await openWordFromEncounters(page);
          await checkSheet(page, '会う');
          if (viewport.width === 390 && theme === 'hokusai') {
            const sheet = page.locator('#sheet');
            const category = sheet
              .locator('p.entry-facts button.pool-tag.cat-chip:visible')
              .first();
            const lens = sheet.locator('.lens-door:visible').first();
            await category.waitFor();
            await lens.waitFor();
            const measure = (locator) =>
              locator.evaluate((control) => {
                const rect = control.getBoundingClientRect();
                const after = getComputedStyle(control, '::after');
                const top = Number.parseFloat(after.top);
                const bottom = Number.parseFloat(after.bottom);
                const expanded =
                  after.content !== 'none' &&
                  after.position === 'absolute' &&
                  Number.isFinite(top) &&
                  Number.isFinite(bottom)
                    ? rect.height - top - bottom
                    : 0;
                return { face: rect.height, target: Math.max(rect.height, expanded) };
              });
            const categorySize = await measure(category);
            const lensSize = await measure(lens);
            expect
              .soft(
                categorySize.target,
                `Word category chip touch height (face ${categorySize.face}px)`,
              )
              .toBeGreaterThanOrEqual(44);
            expect
              .soft(
                lensSize.target,
                `Living World lens door touch height (face ${lensSize.face}px)`,
              )
              .toBeGreaterThanOrEqual(44);
          }
        });
      }, 180000);
    }
  }
});
