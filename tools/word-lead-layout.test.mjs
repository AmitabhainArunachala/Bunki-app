/* global document, getComputedStyle */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { chromium } from 'playwright-core';
import { test } from 'vitest';

const css = readFileSync(
  new URL('../prototypes/corridor/rooms/words.css', import.meta.url),
  'utf8',
);
test('the grid keeps the definition with the word above metadata, controls and kanji', async () => {
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  try {
    const page = await browser.newPage();
    await page.setContent(`<style>:root{--type-lead:18px;--type-reading:23px;--type-hero:36px;--space-1:4px;--space-2:8px;--space-3:12px;--space-4:16px;--space-6:24px;--color-lacquer:#172535;--color-lacquer-ink:#fbf2dd;--tone-raised:#fff;--font-ui:system-ui;--font-headword:serif;--font-reading:serif;--radius-card:4px;}*{box-sizing:border-box}</style>
    <article class="sheet" id="sheet">
     <h2 class="headword">参拝</h2><button class="voice-say" data-voice-say="entry-headword">◁</button>
     <p class="reading">さんぱい</p>
     <p class="word-lead" lang="en">going and worshipping (at a shrine or temple)</p>
     <p class="entry-facts">Noun · 2 kanji <button class="lens-door">Explore this word</button></p>
     <p class="depth-basis">New to you</p>
     <p class="eyebrow" data-sec="kanji">Kanji in this word</p>
    </article>`);
    await page.addStyleTag({ content: css });
    for (const width of [320, 390, 768, 1728]) {
      await page.setViewportSize({ width, height: 844 });
      const rects = await page.evaluate(() =>
        ['.headword', '.reading', '.word-lead', '.entry-facts', '.depth-basis', '.eyebrow'].map(
          (q) => {
            const item = document.querySelector(q),
              b = item.getBoundingClientRect(),
              style = getComputedStyle(item);
            return {
              top: b.top,
              bottom: b.bottom,
              ink: style.color,
              paper: style.backgroundColor,
              size: parseFloat(style.fontSize),
              width: b.width,
              clip: item.scrollWidth > item.clientWidth + 1,
            };
          },
        ),
      );
      const [head, , lead] = rects;
      assert.equal(head.paper, lead.paper);
      assert(
        lead.size >= 18 && lead.bottom <= 480 && lead.width > 170 && !lead.clip,
        JSON.stringify(lead),
      );
      for (let i = 1; i < rects.length; i++)
        assert(rects[i].top >= rects[i - 1].bottom - 1, JSON.stringify({ width, rects }));
    }
  } finally {
    await browser.close();
  }
}, 20000);
