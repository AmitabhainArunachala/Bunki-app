/* global document, window, requestAnimationFrame, Event, PointerEvent */
/** Keep the same mounted path through rotation. Rebuilding the sheet for each
 * viewport misses the stale padding and partial "nary" beside the sticky 宙. */
import { expect, test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { openCorridorSourcePage } from './corridor-source-page.mjs';

const source = corridorDeclarations(
  'modules/return.mjs',
  ['threadRest', 'refitSheetThread', 'revealMountedScaleCurrent'],
  ['refitSheetThread'],
);
const settle = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
      ),
  );

async function mount(page, lang, scale) {
  await page.evaluate(
    async ([ui, kind]) => {
      const root = document.documentElement;
      root.dataset.prototype = 'everything-on';
      root.lang = ui;
      const part = kind === 'part';
      document.body.innerHTML =
        '<section id="sheet" class="sheet ' +
        (part ? 'radical-page' : '') +
        '">' +
        '<nav class="scale-thread" style="position:fixed;box-sizing:border-box;left:0;top:45px;width:100vw;margin:0">' +
        '<button data-scale-out>宙</button><button id="previous" class="scale-bead">' +
        (ui === 'ja' ? '辞書' : 'Dictionary') +
        '</button>' +
        (part
          ? '<button class="scale-bead">地</button><span class="scale-current" aria-current="step">土 つちへん</span>'
          : '<span class="scale-current" aria-current="step">地</span><button class="scale-in">' +
            (ui === 'ja' ? '部品' : 'part') +
            ' ›</button>') +
        '</nav>' +
        (part ? '' : '<div class="kj-hero">地</div>') +
        '</section>';
      const rail = document.querySelector('nav');
      rail.dataset.scale = kind;
      await document.fonts.ready;
      window.revealMountedScaleCurrent(rail);
    },
    [lang, scale],
  );
  await settle(page);
}

async function inspect(page, pick = '[aria-current]') {
  await settle(page);
  return page.evaluate((selector) => {
    const rail = document.querySelector('nav'),
      home = rail.firstElementChild.getBoundingClientRect();
    const end = rail.getBoundingClientRect().left + rail.clientLeft + rail.clientWidth;
    const bead = rail.querySelector(selector).getBoundingClientRect();
    const clipped = [...rail.children]
      .slice(1)
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.left < home.right - 1 && r.right > home.right + 1;
      })
      .map((el) => el.textContent);
    return {
      clipped,
      left: bead.left,
      right: bead.right,
      start: home.right,
      end,
      home: home.width,
      focus: document.activeElement.id,
      scroll: rail.scrollLeft,
    };
  }, pick);
}

test('the full path stays aligned after a width change and yields to touch and focus', async () => {
  const host = await openCorridorSourcePage({
    viewport: { width: 320, height: 844 },
    stylesheets: [
      'fonts.css',
      'corridor.css',
      'editorial.css',
      'rooms/words.css',
      'tighten.css',
      'depth.css',
      'prototype-layer.css',
    ],
  });
  const { page } = host;
  try {
    await page.addScriptTag({ content: source });
    for (const scale of ['part', 'kanji'])
      for (const lang of ['en', 'ja']) {
        await mount(page, lang, scale);
        for (const width of [320, 350, 375, 389, 390, 430, 599, 390, 389, 320]) {
          await page.setViewportSize({ width, height: 844 });
          const row = await inspect(page);
          expect(row.clipped, [scale, lang, width].join(' ')).toEqual([]);
          expect(row.home).toBe(44);
          expect(row.end).toBe(width - 148);
          expect(row.left).toBeGreaterThanOrEqual(row.start - 1);
          expect(row.right).toBeLessThanOrEqual(row.end + 0.5);
        }
      }
    await page.setViewportSize({ width: 599, height: 844 });
    await mount(page, 'en', 'part');
    await page.locator('#previous').focus();
    await page.setViewportSize({ width: 320, height: 844 });
    const key = await inspect(page, '#previous');
    expect(key.focus).toBe('previous');
    expect(key.left).toBeGreaterThanOrEqual(key.start - 1);
    expect(key.right).toBeLessThanOrEqual(key.end + 0.5);

    // An address-bar resize leaves a manually scrolled rail where the learner put it.
    await mount(page, 'en', 'part');
    await page.evaluate(() => {
      document.querySelector('nav').scrollLeft = 0;
    });
    await settle(page);
    await page.setViewportSize({ width: 320, height: 640 });
    expect((await inspect(page)).scroll).toBe(0);

    // A touch between scheduling and the animation frame wins, even on a real width change.
    await page.evaluate(() => {
      const rail = document.querySelector('nav');
      rail.style.width = '350px';
      window.dispatchEvent(new Event('resize'));
      rail.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    });
    expect((await inspect(page)).scroll).toBe(0);
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    const resumed = await inspect(page);
    expect(resumed.scroll).toBeGreaterThan(0);
    expect(resumed.clipped).toEqual([]);
    expect(resumed.right).toBeLessThanOrEqual(resumed.end + 0.5);
  } finally {
    await host.close();
  }
}, 60000);
