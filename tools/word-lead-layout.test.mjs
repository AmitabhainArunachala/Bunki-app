/* global document, getComputedStyle, console */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { chromium } from 'playwright-core';
import { describe, expect, test } from 'vitest';
import { openWordFrame } from './support/word-frame.mjs';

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

describe('word frame', () => {
  test('a word frame never writes inside resize delivery', () => {
    const page = openWordFrame();
    page.finish();
    page.resize();
    page.settle();
    expect(page.sheet.style.getPropertyValue('--sheet-foot-size')).toBe('129px');
  });

  test('one measurement pass opens a word and one replaces its late content', () => {
    const page = openWordFrame();
    const first = page.finish();
    page.change();
    page.refresh();
    page.paint();
    const late = page.finish();
    console.log({ first, late });
    expect(page.draws).toBe(1);
    expect(first).toEqual({ frame: 1, voice: 1 });
    expect(late).toEqual({ frame: 1, voice: 1 });
  });

  test('one frame composes once and identical late content leaves the mounted page intact', () => {
    const page = openWordFrame();
    page.finish();
    page.change();
    page.refresh();
    page.refresh();
    page.refresh();
    page.settle();
    expect([page.builds, page.draws]).toEqual([1, 1]);
    const frame = page.sheet.sheetFrame;
    page.refresh();
    page.settle();
    expect(page.draws).toBe(1);
    expect(page.sheet.sheetFrame).toBe(frame);
  });

  test('a press or a child arriving before paint owns the page', () => {
    const a = openWordFrame();
    a.finish();
    a.refresh();
    a.ctx.wordSheetGesture = { node: a.node, sheet: a.sheet };
    a.settle();
    expect(a.draws).toBe(0);
    expect(a.ctx.wordSheetGesture.pending).toBeTruthy();
    const b = openWordFrame();
    b.finish();
    b.refresh();
    b.ctx.keptPages.set(b.node, b.sheet);
    b.ctx.S.stack.push({ ...b.node });
    b.settle();
    expect(b.draws).toBe(0);
    expect(b.ctx.keptPages.has(b.node)).toBe(false);
  });

  test('an overflowing rail reads its new width once before snapping', () => {
    const page = openWordFrame({ overflow: 130 });
    expect(page.finish()).toEqual({ frame: 1, thread: 1, voice: 1 });
  });

  const strip = (page) => page.sheet.querySelector(':scope > .scale-thread');
  const visible = (rail) => {
    const current = rail.querySelector('[aria-current]').getBoundingClientRect();
    expect(current.left).toBeGreaterThanOrEqual(57);
    expect(current.right).toBeLessThanOrEqual(rail.clientWidth + 1);
  };
  test.each([
    { name: 'rounds down', snap: -0.63, last: false, before: 300 },
    { name: 'rounds up', snap: 0.25, last: false, before: 300 },
    { name: 'ends at the current word', snap: -0.63, last: true, before: 300 },
    { name: 'fits without scrolling', snap: 0, last: true, before: 60 },
  ])('the trail $name and still shows the current word at 200%', (row) => {
    const trail = { ...row, scale: 1 };
    const page = openWordFrame({ trail });
    const counts = page.finish();
    const rail = strip(page);
    const fits = rail.scrollWidth === rail.clientWidth;
    expect(rail.scrollLeft).toBe(fits ? 0 : trail.before + trail.snap);
    expect(counts.thread ?? 0).toBe(fits ? 0 : 1);
    visible(rail);
    trail.scale = 2;
    page.resize();
    page.settle();
    visible(rail);
    if (fits) expect(rail.scrollLeft).toBe(0);
  });

  test.each(['pointerdown', 'wheel', 'touchstart', 'keydown'])(
    '%s takes the trail from a queued resize until Back mounts a fresh trail',
    (event) => {
      const trail = { scale: 1, snap: 0, last: true, before: 300 };
      const page = openWordFrame({ trail });
      page.finish();
      const rail = strip(page);
      page.resize();
      rail.input(event);
      rail.scrollLeft = 0;
      trail.scale = 2;
      page.settle();
      page.resize();
      page.settle();
      expect(rail.scrollLeft).toBe(0);
      page.sheet.scrollTop = 420;
      page.sheet.sheetFrame.release();
      page.sheet.scrollTop = 0;
      page.ctx.renderSheet({ append() {} }, { prebuilt: page.sheet });
      page.settle();
      expect(strip(page)).not.toBe(rail);
      visible(strip(page));
      expect(page.sheet.scrollTop).toBe(420);
    },
  );

  test('speaking and low-contrast controls take their own tones in one pass', () => {
    const page = openWordFrame({ speaking: true });
    expect(page.finish()).toEqual({ frame: 1, voice: 1 });
    expect(page.tones).toEqual(['0', '1', '']);
  });

  test('a focused example stays at its reading position when earlier rows grow', () => {
    const page = openWordFrame();
    page.finish();
    const { ctx, sheet } = page;
    const before = page.box(0, 130);
    const after = page.box(0, 205);
    const doc = ctx.document;
    sheet.scrollTop = 420;
    sheet.contains = (node) => node === before || node === after;
    doc.activeElement = before;
    after.focus = (options) => {
      expect(options).toEqual({ preventScroll: true });
      doc.activeElement = after;
    };
    ctx.indexWordPlaces = (root) => {
      const line = root === sheet ? before : after;
      return { byKey: new Map([['line', line]]), byElement: new Map([[line, 'line']]) };
    };
    const insert = sheet.insertBefore;
    sheet.insertBefore = (...args) => {
      before.isConnected = false;
      doc.activeElement = doc.body;
      insert(...args);
    };
    page.change();
    page.refresh();
    page.settle();
    expect(doc.activeElement).toBe(after);
    expect(sheet.scrollTop).toBe(495);
    expect(page.node.sheetScroll).toBe(495);
  });

  test('the first unchanged arrival also keeps the original frame', () => {
    const page = openWordFrame();
    page.finish();
    const frame = page.sheet.sheetFrame;
    page.refresh();
    page.settle();
    expect(page.draws).toBe(0);
    expect(page.sheet.sheetFrame).toBe(frame);
  });
});
