/* global document, window, URL, localStorage */
// A completed paper must still give the learner the two texts the question compares.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serve } from '../design/studio/dictionary/check.mjs';
import { silenceBrowserAudio } from '../prototypes/corridor/tools/browser-audio-silence.mjs';
import { openShelfDoor } from '../prototypes/corridor/tools/shelf-tools-support.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const app = join(root, 'prototypes/corridor');
const load = (path) => JSON.parse(readFileSync(join(app, 'data/assessment', path), 'utf8'));
const entry = load('catalog.json').entries.find(
  (row) => row.id === 'kairo-original-jlpt-n2-written-01:written-review',
);
const form = load(entry.formPath);
const question = form.items.find((item) => item.id === 'kairo-original-jlpt-n2-written-01:q35');
const pair = question.passages.map((ref) =>
  form.passages.find(
    (p) => p.id === ref.id && p.revisionId === ref.revisionId && p.sha256 === ref.sha256,
  ),
);
const answer = question.response.options.find((o) => o.id === question.response.answerOptionId);
const attribute = (name, id) => `[data-exam-${name}=${JSON.stringify(id)}]`;
const compact = (s) => s.replace(/\s+/gu, '');
function text(node) {
  const body = node.cloneNode(true);
  body.querySelectorAll('rt,.tok-en').forEach((n) => n.remove());
  return body.textContent.replace(/\s+/gu, '');
}

let folder;
let site;
beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'paired-passages-'));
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

async function checkTexts(sections) {
  await sections.nth(1).waitFor({ state: 'visible' });
  expect(await sections.count()).toBe(2);
  for (const [index, source] of pair.entries()) {
    const body = sections.nth(index).locator('p').last();
    expect(await body.isVisible()).toBe(true);
    expect(await body.evaluate(text)).toBe(compact(source.text));
  }
}

async function finishPaper(page) {
  await page.addInitScript(() => {
    localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
    localStorage.setItem('kairo-word-ladder-demo-v1', '1');
    localStorage.setItem('kairo-ui-lang', 'bi');
  });
  await page.goto(site.origin + '/index.html?entry=shelf&ui=bi');
  await page.waitForFunction(
    () => document.body.dataset.ready === '1' && window.__KAIRO_RECORD_SAFETY__?.state().writable,
  );
  await openShelfDoor(page, '#mock-link');
  const level = page.locator(attribute('level', 'N2'));
  if ((await level.getAttribute('aria-pressed')) !== 'true') await level.click();
  await page.locator(attribute('start', entry.id)).click();
  await page.locator('#exam-confirm-start').click();
  await page.locator('.exam-prompt').waitFor();
  const visit = async (id) => {
    const menu = page.locator('.exam-question-map');
    if (!(await menu.evaluate((n) => n.open))) await menu.locator('summary').click();
    await menu.locator(attribute('visit', id)).click();
  };
  await visit(question.id);
  const live = page.locator('.exam-paper .exam-passage');
  await checkTexts(live);
  expect(await live.locator('.japanese-lookup-word').count()).toBe(0);
  const option = attribute('option', answer.id);
  await page.locator(option).click();
  await page.locator(option + '[aria-pressed="true"]').waitFor();
  await visit(form.items.at(-1).id);
  await page.locator('#exam-finish-block').click();
  await page.locator('#exam-confirm-finish').click();
  await page.locator('.exam-score').waitFor();
}

async function review(page) {
  expect(await page.locator('details[data-exam-item]').count()).toBe(40);
  const detail = page.locator('details' + attribute('item', question.id));
  const passages = detail.locator(':scope > section.exam-passage');
  const checkReview = async () => {
    expect(await detail.evaluate((n) => n.open)).toBe(true);
    expect(await page.locator('.exam-score').textContent()).toBe('1 of 40 correct');
    const chosen = detail.locator(':scope > p').filter({ hasText: 'Your answer:' });
    expect(await chosen.evaluate(text)).toBe(compact('Your answer: ' + answer.text));
    await checkTexts(passages);
    // A word's transparent 44 px tap target extends beyond the glyphs at a
    // line end. Check the actual lines, including the headings, and the page.
    const fits = await detail.evaluate((answer) => {
      const page = document.documentElement;
      if (page.scrollWidth > page.clientWidth + 1) return false;
      const bounds = answer.getBoundingClientRect();
      return Array.from(answer.querySelectorAll(':scope > section.exam-passage')).every(
        (section) => {
          const box = section.getBoundingClientRect();
          const left = Math.max(0, bounds.left, box.left);
          const right = Math.min(page.clientWidth, bounds.right, box.right);
          const walker = document.createTreeWalker(section, window.NodeFilter.SHOW_TEXT);
          const line = document.createRange();
          let seen = false;
          while (walker.nextNode()) {
            if (!walker.currentNode.textContent.trim()) continue;
            line.selectNodeContents(walker.currentNode);
            for (const rect of line.getClientRects()) {
              if (!rect.width || !rect.height) continue;
              if (rect.left < left - 1 || rect.right > right + 1) return false;
              seen = true;
            }
          }
          return seen;
        },
      );
    });
    expect(fits).toBe(true);
  };
  expect(await passages.count()).toBe(0);
  await detail.locator('summary').click();
  await checkReview();
  const word = passages.first().locator('.japanese-lookup-word[data-lookup-text="家族"]').first();
  await word.click();
  await word.locator('rt').first().waitFor({ state: 'attached' });
  expect((await word.locator('rt').allTextContents()).join('')).toBe('かぞく');
  await word.click();
  const gloss = word.locator('.tok-en-text');
  await gloss.waitFor();
  expect(await gloss.textContent()).toMatch(/family/iu);
  await word.click();
  const mini = page.locator('#mini .mini-word');
  await mini.waitFor();
  expect(await mini.textContent()).toBe('家族');
  await page.keyboard.press('Escape');
  await page.locator('#mini').waitFor({ state: 'detached' });
  await expect.poll(() => word.getAttribute('data-ladder-rung')).toBeNull();
  await checkReview();
  expect(
    await word.evaluate((n) => {
      const r = n.getBoundingClientRect();
      return (
        r.height > 0 &&
        r.width > 0 &&
        r.top < window.innerHeight &&
        r.bottom > 0 &&
        r.left >= -1 &&
        r.right <= window.innerWidth + 1
      );
    }),
  ).toBe(true);
}

describe.each([
  ['Chromium', chromium],
  ['WebKit', webkit],
])('reading a finished paper in %s', (_name, engine) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({ headless: true });
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });
  it.each([390, 1368])(
    'returns from 家族 to both passages and the chosen answer at %i px',
    async (width) => {
      const context = await browser.newContext({
        viewport: { width, height: width === 390 ? 844 : 900 },
        hasTouch: width === 390,
        serviceWorkers: 'block',
      });
      try {
        await silenceBrowserAudio(context);
        await context.route('**/*', (route) =>
          new URL(route.request().url()).origin === site.origin ? route.continue() : route.abort(),
        );
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await finishPaper(page);
        await review(page);
        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    },
    120_000,
  );
});
