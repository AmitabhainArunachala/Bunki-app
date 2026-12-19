/* global document, getComputedStyle */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { test } from 'vitest';
import { chromium } from 'playwright-core';
import { corridorDeclarations } from './corridor-declarations.mjs';
const source = (name) =>
  readFileSync(new URL('../prototypes/corridor/' + name, import.meta.url), 'utf8');
test('jump to real sections by keyboard, skip missing sections, large usable text at phone widths', async () => {
  const browser = await chromium.launch({ args: ['--mute-audio'] });
  try {
    const page = await browser.newPage();
    for (const lang of ['en', 'ja']) {
      await page.setContent(
        '<style>' +
          source('rooms/words.css') +
          '</style><div class="sheet" id="sheet"><h2 class="headword">参拝</h2><p class="reading">さんぱい</p><p class="word-lead">visit a shrine to pray</p><p class="entry-facts">Noun</p><p class="depth-basis">New to you</p><p class="eyebrow" data-sec="kanji">kanji</p><div class="entry-rows"></div><p class="eyebrow" data-sec="meaning">meaning</p><section class="senses"></section><p class="eyebrow" data-sec="examples">examples</p></div>',
      );
      const src = corridorDeclarations('corridor.js', ['wordSectionLinks']);
      await page.evaluate(
        ({ lang, src }) => {
          const el = (tag, c, txt) => {
            const node = document.createElement(tag);
            if (c) node.className = c;
            if (txt) node.textContent = txt;
            return node;
          };
          const apply = new Function('el', 'tx', src + ';return wordSectionLinks;')(el, (ja, en) =>
            lang === 'ja' ? ja : en,
          );
          apply(document.getElementById('sheet'));
        },
        { lang, src },
      );
      for (const w of [320, 390, 1728]) {
        await page.setViewportSize({ width: w, height: 845 });
        const btns = page.locator('#sheet .word-jumps button');
        assert.equal(await btns.count(), 3);
        assert.equal(
          await page.locator('#sheet .word-jumps').evaluate((nav) => {
            const heading = nav.parentElement.querySelector('p[data-sec]');
            return nav.nextElementSibling === heading;
          }),
          true,
          'assistive technology must reach the shortcuts before the first section',
        );
        const metrics = await btns.evaluateAll((ns) =>
          ns.map((b) => {
            const r = b.getBoundingClientRect();
            return [r.width, r.height, r.x, r.right, parseFloat(getComputedStyle(b).fontSize)];
          }),
        );
        assert(
          metrics.every(
            ([a, b, c, d, f]) =>
              a >= 44 && b >= 44 && c >= 0 && d <= w && f >= (lang === 'ja' ? 18 : 14),
          ),
          JSON.stringify(metrics),
        );
        for (const key of ['kanji', 'meaning', 'examples']) {
          const dest = page.locator('#sheet .word-jumps button[data-section="' + key + '"]');
          await dest.focus();
          await dest.press('Enter');
          assert.equal(await page.evaluate(() => document.activeElement.dataset.sec), key);
        }
      }
    }
  } finally {
    await browser.close();
  }
}, 18000);
test('the learner sees the reading for a phrase and has a labelled way to open a whole example, separate from playback', () => {
  const draw = corridorDeclarations('corridor.js', ['renderWordNode']);
  assert.match(draw, /wordSectionLinks\(sheet\)/u);
  assert.match(draw, /Word by word/u);
  assert.match(draw, /語ごとに/u);
  assert.doesNotMatch(draw, /text\.append\(sentenceDoor\(/u);
  assert.match(corridorDeclarations('modules/word-guide.mjs', ['renderWordUse']), /use-kana/u);
});
