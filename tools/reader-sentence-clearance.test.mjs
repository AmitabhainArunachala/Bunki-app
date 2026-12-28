/* global document, window, localStorage, getComputedStyle, URL, requestAnimationFrame */
// Read one actual article at the point where the word card used to jump under the bottom bar.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serve } from '../design/studio/dictionary/check.mjs';
import { silenceBrowserAudio } from '../prototypes/corridor/tools/browser-audio-silence.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const app = join(root, 'prototypes/corridor');
const article = JSON.parse(
  readFileSync(join(app, 'data/articles/global-voices-2026-09-28-65726.json'), 'utf8'),
);
const sentence = article.text.split('。')[0] + '。';
const token = '#reader .tok[data-index="1"][data-word="郊外"]';
const door = '#mini #mini-sentence-open';
const back = '#mini #mini-sentence-back';

let folder;
let site;
beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'sentence-clearance-'));
  for (const file of buildCorridorModules(root)) {
    const path = join(folder, file.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.bytes);
  }
  writeFileSync(
    join(folder, 'build-identity.json'),
    '{"schemaVersion":1,"product":"KAIRO","files":[]}',
  );
  site = await serve(folder, app);
}, 120_000);
afterAll(async () => {
  await site?.close();
  if (folder) rmSync(folder, { recursive: true, force: true });
});

async function settle(page, selector) {
  await page.locator(selector).waitFor();
  await page.evaluate(async (target) => {
    await document.fonts.ready;
    let last;
    let stable = 0;
    for (let i = 0; i < 90; i++) {
      await new Promise(requestAnimationFrame);
      const rect = document.querySelector(target)?.getBoundingClientRect();
      const at = [rect?.top, rect?.left, rect?.width, rect?.height, window.scrollY].join();
      stable = at === last && rect ? stable + 1 : 0;
      if (stable >= 5) return;
      last = at;
    }
    throw Error('Unstable control ' + target);
  }, selector);
}

// A locator click scrolls its target into view and can hide the very bug under test.
async function press(page, selector, touch) {
  const { x, y, hit } = await page.locator(selector).evaluate((el) => {
    const r = el.getClientRects()[0];
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    return { x, y, hit: el.contains(document.elementFromPoint(x, y)) };
  });
  expect(hit, selector).toBe(true);
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

async function openWord(page, touch) {
  await page
    .locator(token)
    .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  // A reading and a gloss can precede the card. Advance only after observing each new step.
  let last = null;
  for (let i = 0; i < 3; i++) {
    await settle(page, token);
    await press(page, token, touch);
    await page.waitForFunction(
      ({ token, last }) => {
        const rung = document.querySelector(token)?.dataset.ladderRung;
        return (
          !!document.querySelector('#mini') ||
          (rung !== last && ['reading', 'gloss'].includes(rung))
        );
      },
      { token, last },
    );
    if (await page.locator('#mini').count()) break;
    last = await page.locator(token).getAttribute('data-ladder-rung');
  }
  // The first encounter can paint its dot after the dictionary answers.
  await settle(page, '#mini[data-depth="met"] #mini-sentence-open');
  await page.locator(door).evaluate((button) => {
    const card = button.closest('#mini');
    if (button.getBoundingClientRect().bottom > card.getBoundingClientRect().bottom)
      card.scrollTop = card.scrollHeight;
  });
  await settle(page, door);
}

function position(card) {
  return {
    top: card.getBoundingClientRect().top,
    scroll: window.scrollY,
    word: card.querySelector('.mini-word').textContent,
    focus: document.activeElement.id,
  };
}

function measure(card) {
  const box = card.getBoundingClientRect();
  const rect = (selector) => card.querySelector(selector).getBoundingClientRect();
  const edge = (selector, side) => {
    const node = document.querySelector(selector);
    const r = node?.getBoundingClientRect();
    if (!r?.height || r.left >= box.right || r.right <= box.left || node.dataset.docked) return;
    if (
      selector === '#layers-mark' ||
      ['fixed', 'sticky'].includes(getComputedStyle(node).position)
    )
      return r[side];
  };
  const ceiling = Math.max(
    8,
    edge('#app > .chrome', 'bottom') ?? 0,
    edge('#app > .scale-thread', 'bottom') ?? 0,
  );
  const floor = Math.min(
    window.innerHeight,
    ...['#primary-tabs', '.listen-row', '#layers-mark', '.kp-grades'].map(
      (s) => edge(s, 'top') ?? window.innerHeight,
    ),
  );
  const visible = (r) =>
    r.height > 0 &&
    r.width > 0 &&
    r.left >= 0 &&
    r.right <= window.innerWidth &&
    r.top >= Math.max(box.top, ceiling) - 0.5 &&
    r.bottom <= Math.min(box.bottom, floor) + 0.5;
  const quote = card.querySelector('.mini-sentence-full');
  const range = document.createRange();
  range.selectNodeContents(quote);
  const lines = [...range.getClientRects()].filter((r) => r.width && r.height);
  const word = card.querySelector('.mini-word');
  const head = word.getBoundingClientRect();
  const reading = rect('.mini-reading');
  const dot = getComputedStyle(word, '::after');
  const diameter = parseFloat(dot.width);
  const ring = dot.boxShadow === 'none' ? 0 : 2;
  const gap = reading.left - head.right - parseFloat(dot.marginInlineStart) - diameter - ring;
  return {
    ceiling,
    floor,
    top: box.top,
    bottom: quote.getBoundingClientRect().bottom,
    whole: visible(quote.getBoundingClientRect()) && lines.length > 0 && lines.every(visible),
    text: quote.textContent,
    mark: quote.querySelector('mark')?.textContent,
    title: card.querySelector('#mini-sentence-title').textContent,
    word: word.textContent,
    reading: card.querySelector('.mini-reading').textContent,
    head:
      visible(head) && visible(reading) && head.bottom > reading.top && reading.bottom > head.top,
    depth: card.dataset.depth,
    dot: dot.content !== 'none' && diameter === 6 && dot.backgroundColor !== 'rgba(0, 0, 0, 0)',
    gap,
    focus: document.activeElement.id,
    back: visible(rect('#mini-sentence-back')),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    boxes: {
      word: [head.left, head.top, head.right, head.bottom].map(Math.round),
      reading: [reading.left, reading.top, reading.right, reading.bottom].map(Math.round),
      card: [box.left, box.top, box.right, box.bottom].map(Math.round),
      classes: card.className,
      layout: getComputedStyle(card.querySelector('.mini-head-text')).display,
    },
  };
}

for (const engine of [chromium, webkit]) {
  describe(engine.name() + ' reader', () => {
    let browser;
    beforeAll(async () => {
      browser = await engine.launch({ headless: true });
    }, 30_000);
    afterAll(async () => {
      await browser?.close();
    });

    for (const [width, height] of [
      [320, 700],
      [390, 844],
      [1368, 900],
    ]) {
      it.each(['bi', 'ja'])(
        'keeps the whole sentence and its dot clear at ' + width + 'px in %s',
        async (ui) => {
          const touch = width < 520;
          const context = await browser.newContext({
            viewport: { width, height },
            hasTouch: touch,
            deviceScaleFactor: touch ? 2 : 1,
            serviceWorkers: 'block',
            reducedMotion: 'reduce',
          });
          try {
            await silenceBrowserAudio(context);
            await context.route('**/*', (route) =>
              new URL(route.request().url()).origin === site.origin
                ? route.continue()
                : route.abort(),
            );
            await context.addInitScript(() => {
              localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
              localStorage.setItem('kairo-word-ladder-demo-v1', '1');
              localStorage.setItem('kairo-theme', 'yoru');
            });
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.goto(
              site.origin + '/index.html?read=' + encodeURIComponent(article.id) + '&ui=' + ui,
            );
            await page.waitForFunction(
              () => document.body.dataset.ready === '1' && document.body.dataset.view === 'reader',
            );
            await openWord(page, touch);
            const mini = page.locator('#mini');
            const before = await mini.evaluate(position);
            expect(before.word).toBe('郊外');
            await press(page, door, touch);
            await settle(page, '#mini.is-sentence .mini-sentence-full');
            expect((await mini.evaluate(measure)).whole).toBe(true);
            // The article's English can arrive late and cause a second placement.
            await settle(page, '#mini .reader-context-en[lang="en"]');
            const view = await mini.evaluate(measure);
            console.log(`CARD ${engine.name()} ${width} ${ui} ${JSON.stringify(view)}`);
            await page.screenshot({
              path: join(process.env.KAIRO_EVIDENCE_DIR, `${engine.name()}-${width}-${ui}.png`),
            });
            expect(view).toMatchObject({
              title: ui === 'ja' ? 'この文' : 'This sentence',
              text: sentence,
              mark: '郊外',
              word: '郊外',
              reading: 'こうがい',
              head: true,
              whole: true,
              depth: 'met',
              dot: true,
              focus: 'mini-sentence-back',
              back: true,
            });
            expect(view.gap).toBeGreaterThanOrEqual(3);
            expect(view.overflow).toBeLessThanOrEqual(1);
            // Hold the word still unless the last line needs room above the controls.
            const lastTop = view.floor - 8 - (view.bottom - view.top);
            const expected = Math.max(view.ceiling, Math.min(before.top, lastTop));
            expect(Math.abs(view.top - expected)).toBeLessThanOrEqual(1);
            await press(page, back, touch);
            await settle(page, door);
            const returned = await mini.evaluate(position);
            expect(returned.word).toBe(before.word);
            expect(returned.focus).toBe('mini-sentence-open');
            expect(Math.abs(returned.scroll - before.scroll)).toBeLessThanOrEqual(1);
            expect(Math.abs(returned.top - before.top)).toBeLessThanOrEqual(1);
            expect(errors).toEqual([]);
          } finally {
            await context.close();
          }
        },
        60_000,
      );
    }
  });
}
