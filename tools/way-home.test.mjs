/* global getComputedStyle */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { chromium } from 'playwright-core';
import { corridorDeclarations } from './corridor-declarations.mjs';
const file = (p) => readFileSync(new URL('../prototypes/corridor/' + p, import.meta.url), 'utf8');
test('the action itself says what a visit offers, with a real route back home at any width', async () => {
  const browser = await chromium.launch({ args: ['--mute-audio'] });
  try {
    const page = await browser.newPage();
    await page.setContent(`<style>${file('editorial.css')}\n${file('living-world/lw.css')}</style>
 <div id="sheet"><header class="sheet-bar"><button class="bar-home"><span class="bar-home-mark">宙</span><span class="bar-home-word">Home</span></button></header></div>
 <div class="lw-dialog" data-on-page><div class="lw-way"><button class="lw-back lw-home"><span class="lw-home-mark">宙</span><span class="lw-back-ext">Home</span></button></div></div>`);
    for (const width of [320, 350, 375, 390, 430, 660, 780, 1728]) {
      await page.setViewportSize({ width, height: 844 });
      for (const selector of ['.bar-home-word', '.lw-home .lw-back-ext']) {
        const result = await page.locator(selector).evaluate((n) => {
          const style = getComputedStyle(n),
            box = n.getBoundingClientRect(),
            b = n.parentElement.getBoundingClientRect();
          return {
            text: n.textContent,
            w: box.width,
            ht: box.height,
            clipped: style.clipPath !== 'none',
            h: b.height,
            target: b.width,
          };
        });
        assert(
          result.w >= 25 &&
            result.ht >= 12 &&
            !result.clipped &&
            result.h >= 44 &&
            result.target >= 44,
          selector + width + JSON.stringify(result),
        );
      }
    }
  } finally {
    await browser.close();
  }
}, 15000);
test('practice action is descriptive, stale typed errors clear on choices and the learner can still type', () => {
  const lens = corridorDeclarations('corridor.js', ['lensDoor']);
  assert.doesNotMatch(lens, /版 /u);
  assert.match(lens, /Parts and practice/u);
  assert.match(lens, /練習/u);
  const modal = file('living-world/lw-modal.mjs');
  const section = modal.slice(
    modal.indexOf('function showS3Choices'),
    modal.indexOf('function submitPlain'),
  );
  assert.match(section, /\.value\s*=\s*''/u);
  assert.match(section, /\.focus\(/u);
  assert.doesNotMatch(section, /\.disabled\s*=\s*true/u);
  assert.doesNotMatch(modal, /Not that one. Try again, or ask for choices\./u);
});
