/* global document, navigator, window, Event, EventTarget, StorageEvent, URL, process */
// A newer version of the app never takes over while a refused save still stands on the screen: the learner has to see
// that the last step is missing. The save is refused in the browser's own store; the waiting version is a stand-in.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serve } from '../design/studio/dictionary/check.mjs';
import { visitToday } from '../prototypes/corridor/tools/navigation-runtime-support.mjs';
import { armRecordWriteFailure } from '../prototypes/corridor/tools/record-test-support.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const QUIZ = {
  qs: ['朝、学校へ行きます。', '友達に電話をかけます。', '今日はいい天気です。'].map((q) => ({
    q,
    opts: ['学校', '電話', '時計', '空'],
    right: 0,
    why: 'Synthetic.',
  })),
  ix: 0,
  picked: null,
  correct: 0,
  ts: 1_785_000_000_000,
};

/** Runs in the page before the app: a record with an open quiz, and an offline worker whose newer version waits when
 * the test says so. */
function before(quiz) {
  window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
  if (!window.sessionStorage.getItem('seeded')) {
    window.sessionStorage.setItem('seeded', '1');
    window.localStorage.setItem(
      'kairo-corridor-v1',
      JSON.stringify({ v: 1, taken: [], aiQuiz: quiz, revlog: [], obslog: [], srs: {} }),
    );
  }
  const own = Object.assign(new EventTarget(), {
    waiting: null,
    installing: null,
    active: {},
    update: async () => {},
  });
  const workers = Object.assign(new EventTarget(), {
    controller: { postMessage() {} },
    ready: Promise.resolve(own),
    register: async () => own,
    getRegistration: async () => own,
    getRegistrations: async () => [own],
    startMessages() {},
  });
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: workers });
  window.__asked = 0;
  window.__comeBack = () => {
    own.waiting = { postMessage: () => (window.__asked += 1) };
    window.scrollTo(0, 0);
    document.dispatchEvent(new Event('visibilitychange'));
  };
}

let folder;
let site;
beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'update-save-'));
  for (const file of buildCorridorModules(REPO)) {
    const to = join(folder, file.path.replace(/^\/+/, ''));
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, file.bytes);
  }
  writeFileSync(
    join(folder, 'build-identity.json'),
    '{"schemaVersion":1,"product":"KAIRO","files":[]}',
  );
  site = await serve(folder, join(REPO, 'prototypes/corridor'));
}, 120_000);
afterAll(async () => {
  await site?.close();
  if (folder) rmSync(folder, { recursive: true, force: true });
});

describe.skipIf(!process.env.CI && !process.env.BUNKI_BROWSER).each([
  ['chromium', chromium],
  ['webkit', webkit],
])('a newer version waits, %s', (name, engine) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch();
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });

  const open = async (run) => {
    const context = await browser.newContext({
      viewport: { width: 1000, height: 800 },
      serviceWorkers: 'block',
    });
    try {
      await context.addInitScript(before, QUIZ);
      const page = await context.newPage();
      await page.goto(`${site.origin}/index.html?entry=shelf&ui=bi`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForFunction(() => document.body?.dataset.ready === '1');
      await visitToday(page);
      await page.locator('#aiq-drop').waitFor();
      await run(page);
    } finally {
      await context.close();
    }
  };
  const asked = async (page) => {
    await page.evaluate(() => window.__comeBack());
    await page.waitForTimeout(400);
    return page.evaluate(() => [window.__asked, document.querySelectorAll('.app-update').length]);
  };

  it(
    'takes over when nothing is begun',
    () =>
      open(async (page) => {
        expect(await asked(page)).toEqual([1, 1]);
      }),
    60_000,
  );

  it(
    'waits while a refused save stands on the screen, and comes once the learner has loaded the page again',
    () =>
      open(async (page) => {
        await armRecordWriteFailure(page, 'quota', { roots: ['aiQuiz'] });
        await page.locator('#aiq-drop').click();
        await page.locator('#store-alert').waitFor({ state: 'visible' });
        expect(await asked(page)).toEqual([0, 0]);
        expect(await page.locator('#store-alert').isVisible()).toBe(true);
        await page.locator('#record-reload').click();
        await page.waitForFunction(
          () => document.body?.dataset.ready === '1' && !window.__recordTestFault,
        );
        await visitToday(page);
        await page.locator('#aiq-drop').waitFor();
        expect(await asked(page)).toEqual([1, 1]);
      }),
    60_000,
  );

  it(
    'still takes over in a window that may only read: loading again is what helps there',
    () =>
      open(async (page) => {
        await page.evaluate(() =>
          window.dispatchEvent(new StorageEvent('storage', { key: 'kairo-corridor-v1' })),
        );
        await page.locator('#store-alert').waitFor({ state: 'visible' });
        expect(await asked(page)).toEqual([1, 1]);
        const layer = (q) =>
          page.locator(q).evaluate((n) => Number(window.getComputedStyle(n).zIndex));
        expect(await layer('#store-alert')).toBeGreaterThan(await layer('.app-update'));
      }),
    60_000,
  );
});
