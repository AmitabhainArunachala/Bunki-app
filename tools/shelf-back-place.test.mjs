/* global URL, document, window, process, requestAnimationFrame */
// Back puts the shelf where it was left. A headline's short quoted phrase stands as one unit when its row is drawn
// and goes back to its words where the column is too narrow for it (fitJaWords), which gives the headline a line
// more. That waited for the next frame, the place was put back before it, and every row below such a headline stood
// one line higher than the reader had left it (25 px on a phone, measured 2026-12-27). The headline is found with the
// app's own word rule, so the test doesn't hang on one article.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serve } from '../design/studio/dictionary/check.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const rule = corridorDeclarations(
  'corridor.js',
  [
    'JA_KANJI',
    'JA_KANA_RUN',
    'JA_COUNTER',
    'JA_OPENS_WORD',
    'JA_CLOSES',
    'jaSegmenter',
    'jaWords',
    'jaWordGroups',
    'JA_KANA_WORDS',
    'jaMendSegments',
    'jaGroupSegments',
    'jaQuotedRuns',
  ],
  ['jaQuotedRuns'],
);
const ROWS = '#shelf-reading-results .shelf-item';

let folder;
let site;
beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'shelf-back-place-'));
  for (const file of buildCorridorModules(REPO)) {
    const path = join(folder, file.path.replace(/^\/+/, ''));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.bytes);
  }
  writeFileSync(
    join(folder, 'build-identity.json'),
    '{"schemaVersion":1,"product":"KAIRO","files":[]}',
  );
  site = await serve(folder, join(REPO, 'prototypes/corridor'));
}, 120_000);
afterAll(async () => {
  await site?.close();
  if (folder && existsSync(folder)) rmSync(folder, { recursive: true, force: true });
});

describe.skipIf(!process.env.CI && !process.env.BUNKI_BROWSER).each([
  ['chromium', chromium, ['--mute-audio']],
  ['webkit', webkit, []],
])('the shelf after Back, %s', (name, engine, args) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({ headless: true, args });
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });

  it('stands where it was left, below a headline whose quoted phrase is wider than its column', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      serviceWorkers: 'block',
    });
    const errors = [];
    try {
      await context.addInitScript(() => {
        window.localStorage.setItem('kairo-ui-lang', 'ja');
        window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
        window.localStorage.setItem('kairo-shelf-day', '2026-10-01');
      });
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${site.origin}/index.html?entry=shelf`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(
        (rows) =>
          document.body.dataset.ready === '1' && document.querySelectorAll(rows).length > 60,
        ROWS,
      );
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1200);

      // a headline with a quoted phrase the word rule keeps as one unit, of which no unit is left: it was too wide for
      // the column and went back to its words
      const rows = await page.evaluate(`(() => {
        ${rule}
        return [...document.querySelectorAll(${JSON.stringify(ROWS)})].map((card) => {
          const title = card.querySelector('.shelf-title');
          return {
            id: card.dataset.passage,
            quoted: title ? jaQuotedRuns(jaWords(title.textContent)).size : 0,
            units: title ? title.querySelectorAll('.ja-unit[data-ja-quote]').length : 0,
          };
        });
      })()`);
      const at = rows.findIndex(
        (row, i) => i >= 8 && i + 4 < rows.length && row.quoted > row.units,
      );
      expect(
        at,
        'the shelf holds no headline any more whose quoted phrase is wider than its column: this test needs one',
      ).toBeGreaterThan(0);
      const witness = rows[at].id;
      const target = rows[at + 4].id;

      const place = () =>
        page.evaluate(
          ([rows, witness, target]) => {
            const row = (id) =>
              [...document.querySelectorAll(rows)].find((card) => card.dataset.passage === id);
            return {
              headline: row(witness).offsetHeight,
              units: row(witness).querySelectorAll('.shelf-title .ja-unit[data-ja-quote]').length,
              top: Math.round(row(target).getBoundingClientRect().top),
            };
          },
          [ROWS, witness, target],
        );
      await page.evaluate(
        ([rows, target]) => {
          const card = [...document.querySelectorAll(rows)].find(
            (c) => c.dataset.passage === target,
          );
          window.scrollTo(0, card.getBoundingClientRect().top + window.scrollY - 360);
        },
        [ROWS, target],
      );
      await page.waitForTimeout(800);
      const left = await place();

      await page.locator(`${ROWS}[data-passage="${target}"] .shelf-open`).click();
      await page.locator('#reader .tok').first().waitFor();
      await page.waitForTimeout(400);
      // every frame from here on: the headline's row and the place, as soon as the shelf stands again
      await page.evaluate(
        ([rows, witness, target]) => {
          window.__frames = [];
          const tick = () => {
            const row = (id) =>
              [...document.querySelectorAll(rows)].find((card) => card.dataset.passage === id);
            const headline = row(witness);
            const below = row(target);
            if (headline && below)
              window.__frames.push({
                headline: headline.offsetHeight,
                units: headline.querySelectorAll('.shelf-title .ja-unit[data-ja-quote]').length,
                top: Math.round(below.getBoundingClientRect().top),
              });
            if (window.__frames.length < 60) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        },
        [ROWS, witness, target],
      );
      await page.locator('#back').click();
      await page.waitForFunction(() => window.__frames.length >= 60);
      const frames = await page.evaluate(() => window.__frames);

      // in the frame the shelf is drawn in, the phrase has gone back to its words and the headline has all its lines,
      // so the place is put back on the page as it will stay
      expect(
        { height: frames[0].headline, phraseUnits: frames[0].units },
        'the headline’s row in the first frame after Back',
      ).toEqual({ height: left.headline, phraseUnits: left.units });
      expect(frames.at(-1).headline).toBe(left.headline);
      expect(
        Math.abs(frames.at(-1).top - left.top),
        `the row below stood at ${left.top} and came back at ${frames.at(-1).top}`,
      ).toBeLessThanOrEqual(1);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 120_000);
});
