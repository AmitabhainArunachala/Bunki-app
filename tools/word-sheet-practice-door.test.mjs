/* global document */
/** The word page is a fixed, scrolling grid. A practice door there with a title and a line under it (Three Lost
 * Bookmarks on 端, 橋 and 箸) kept the 44px row its min-height asked for: its text spilled over "Study progress" below,
 * and a tap on the spilled line could land on the fold instead of the door. The door's row holds the whole door. */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CORRIDOR, openCorridorSourcePage } from './corridor-source-page.mjs';

const stylesheets = [
  ...readFileSync(`${CORRIDOR}/index.html`, 'utf8').matchAll(
    /<link rel="stylesheet" href="([^"]+)"/gu,
  ),
].map((m) => m[1]);

const filler = Array.from(
  { length: 14 },
  (_, i) => `<section class="word-use"><p>${'端から端まで歩いた。'.repeat(6)} ${i}</p></section>`,
).join('');
const html =
  '<div id="app"><div id="sheet" class="sheet">' +
  '<h2 class="headword">端</h2><p class="reading">はし</p>' +
  filler +
  '<p class="eyebrow" data-sec="practice">練習</p>' +
  '<button type="button" id="paper-quest-word" class="study-door" style="order:41">' +
  '<span class="study-door-t">Three Lost Bookmarks</span>' +
  '<span class="study-door-sub">Follow はし through three stories</span></button>' +
  '<div class="study-fold"><button type="button" class="fold-head"><span class="fold-title">Study progress</span></button></div>' +
  '</div></div>';

for (const viewport of [
  { width: 1728, height: 1000 },
  { width: 390, height: 844 },
]) {
  test(`the practice door keeps its own text and taps at ${viewport.width}px`, async () => {
    const host = await openCorridorSourcePage({ stylesheets, html, viewport });
    try {
      const { page } = host;
      await page.evaluate(() => {
        document.documentElement.dataset.prototype = 'everything-on';
        document.body.className = 'v-depth-layered ui-bi';
      });
      await page.locator('#paper-quest-word').scrollIntoViewIfNeeded();
      const row = await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        const door = document.getElementById('paper-quest-word');
        const fold = sheet.querySelector('.study-fold');
        const sub = door.querySelector('.study-door-sub').getBoundingClientRect();
        const box = door.getBoundingClientRect();
        const hit = document.elementFromPoint(sub.left + 8, sub.top + sub.height / 2);
        return {
          overflowing: sheet.scrollHeight > sheet.clientHeight,
          spill: door.scrollHeight - door.clientHeight,
          subBottom: sub.bottom,
          doorBottom: box.bottom,
          foldTop: fold.getBoundingClientRect().top,
          tapLandsOnDoor: door.contains(hit),
        };
      });
      // the bug lives only where the page scrolls inside its fixed sheet
      expect(row.overflowing).toBe(true);
      expect(row.spill).toBeLessThanOrEqual(1);
      expect(row.subBottom).toBeLessThanOrEqual(row.doorBottom + 0.5);
      expect(row.doorBottom).toBeLessThanOrEqual(row.foldTop + 0.5);
      expect(row.tapLandsOnDoor).toBe(true);
    } finally {
      await host.close();
    }
  }, 60_000);
}
