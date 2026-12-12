/* global window */
import { readFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';

import { chromium } from 'playwright-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { resolveLivingEntry } from '../prototypes/corridor/living-world/lw-data.mjs';
import { normalizeReadingAnswer } from '../prototypes/corridor/modules/romaji-kana.mjs';
import { dueDecision } from './support/living-world-due.mjs';

// Same host contract as livingWorldHost. No dictionary entry for 学校外.
const kanji = { on: ['ガク'], kun: ['まな.ぶ'], m: 'study', radChar: '子' };
const word = { reading: 'がっこう', meaning: 'school' };
const host = {
  getKanji: (ch) => (ch === '学' ? kanji : null),
  getWord: (term) => (term === '学校' ? word : null),
};

function answers(entry) {
  return new Set(
    [entry?.reading, ...(entry?.altReadings ?? [])].filter(Boolean).map(normalizeReadingAnswer),
  );
}

describe('Living World reading evidence', () => {
  it('accepts only whole-word readings of 学校', () => {
    const entry = resolveLivingEntry('学校', host);
    expect(entry.term).toBe('学校');
    expect(answers(entry)).toEqual(new Set(['がっこう']));
  });

  it('preserves both on and kun readings for a single kanji', () => {
    const entry = resolveLivingEntry('学', host);
    expect(entry.term).toBe('学');
    expect([...answers(entry)]).toEqual(expect.arrayContaining(['がく', 'まなぶ']));
  });

  it('offers no gradable answer when the word has no dictionary reading', () => {
    for (const rec of [null, { reading: '', meaning: 'off campus' }]) {
      expect(answers(resolveLivingEntry('学校外', { ...host, getWord: () => rec }))).toEqual(
        new Set(),
      );
    }
  });

  it('uses the displayed 清水 readings even when entered through 清', () => {
    const entry = resolveLivingEntry('清', host);
    expect(entry.term).toBe('清水');
    expect(answers(entry)).toEqual(new Set(['しみず', 'きよみず', 'せいすい']));
  });
});

// Drive the shipped modal. Intercept the reporting boundary, then let the actual
// scheduling policy judge the captured attempt with a due card in memory.
describe('Living World plain recall', () => {
  let browser;
  let page;
  const origin = 'http://recall.invalid';
  const root = new URL('../prototypes/corridor/', import.meta.url);
  const action = (name) => page.locator('[data-act="' + name + '"]:visible').first();
  const input = () => page.locator('[data-el="s3-input"]');
  const answerChip = () =>
    page.locator('[data-el="s3-chips"] button').filter({ hasText: 'がっこう' });
  const attempts = () => page.evaluate(() => window.attempts);

  beforeAll(async () => {
    browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  }, 30000);
  afterAll(async () => {
    await browser?.close();
  });
  afterEach(async () => {
    await page?.close();
  });
  beforeEach(async () => {
    page = await browser.newPage({
      serviceWorkers: 'block',
      viewport: { width: 1200, height: 900 },
    });
    page.setDefaultTimeout(10000);
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><meta charset="utf-8"><body></body>',
        });
      if (!/^\/(?:living-world|modules)\/[a-z0-9-]+\.(?:mjs|css)$/.test(url.pathname))
        return route.abort();
      const file = fileURLToPath(new URL(url.pathname.slice(1), root));
      return route.fulfill({
        body: readFileSync(file),
        contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript',
      });
    });
    await page.goto(origin);
    await page.addScriptTag({
      type: 'module',
      content:
        "import { openLivingWorld } from '/living-world/lw-modal.mjs'; window.openWorld = openLivingWorld;",
    });
    await page.waitForFunction(() => typeof window.openWorld === 'function');
  }, 30000);

  async function start(text = '学校') {
    await page.evaluate(
      async ({ text, kanji, word }) => {
        window.attempts = [];
        window.__KAIRO_HOOKS__ = {
          report: async (attempt) => {
            window.attempts.push(window.structuredClone(attempt));
            return { write: false };
          },
        };
        await window.openWorld({
          text,
          host: {
            getKanji: (ch) => (ch === '学' ? kanji : null),
            getWord: (term) => (term === '学校' ? word : null),
          },
        });
      },
      { text, kanji, word },
    );
    if (
      text !== '学校' &&
      (!(await action('to-master').isVisible()) || !(await action('to-master').isEnabled()))
    )
      return;
    await action('to-master').click();
    for (const choice of await page.locator('[data-el="s1-choices"] button').all()) {
      if ((await action('s1-next').isVisible()) || (await action('s2-next').isVisible())) break;
      await choice.click();
    }
    // Step 1 advances automatically after 1.5 seconds and can disappear before a click lands.
    await action('s2-next').waitFor({ state: 'visible' });
    if (
      text !== '学校' &&
      (!(await action('s2-next').isVisible()) || !(await action('s2-next').isEnabled()))
    )
      return;
    await action('s2-next').click();
    if (text !== '学校') return;
    await input().waitFor({ state: 'visible' });
    expect(await page.locator('[data-el="s3-word"]').innerText()).toBe('学校');
  }

  async function typeAnswer(reading) {
    await input().fill(reading);
    await input().press('Enter');
  }

  async function onlyAttempt() {
    await page.waitForFunction(() => window.attempts.length > 0);
    const rows = await attempts();
    expect(rows).toHaveLength(1);
    expect(rows[0].item).toMatchObject({ kind: 'word', term: '学校', reading: 'がっこう' });
    return rows[0];
  }

  it('cannot judge or schedule a word without a whole-word reading', async () => {
    await start('学校外');
    // A missing reading may leave practice unavailable. If the input remains,
    // trying the first kanji must never complete or report a review.
    if ((await input().isVisible()) && (await input().isEditable())) await typeAnswer('まな');
    expect(await attempts()).toEqual([]);
    expect(await page.locator('[data-el="s4-summary"]').isVisible()).toBe(false);
  }, 20000);

  it('never reports the first kanji reading as a correct word', async () => {
    await start();
    for (const partial of ['がく', 'まなぶ', 'まな']) {
      await typeAnswer(partial);
      expect(await attempts()).toEqual([]);
      expect(await input().isEnabled()).toBe(true);
    }
  }, 40000);

  it('still grants successful credit for genuinely uncued recall', async () => {
    await start();
    expect(await page.locator('[data-el="s3-chips"] button:visible').count()).toBe(0);
    await typeAnswer('がっこう');
    const attempt = await onlyAttempt();
    expect(attempt.help).toEqual([]);
    const result = dueDecision(attempt);
    expect(result.write).toBe(true);
    expect(result.rating).toBeGreaterThan(1);
  }, 20000);

  it.each(['typed', 'clicked'])(
    'counts seeing choices before a %s answer as a reading reveal',
    async (mode) => {
      await start();
      expect(await answerChip().isVisible()).toBe(false);
      await action('s3-choices').click();
      await answerChip().waitFor({ state: 'visible' });
      // This timestamp distinguishes disclosure on opening from annotating only at submission.
      const shownBy = await page.evaluate(() => Date.now());
      await page.waitForFunction((bound) => Date.now() > bound, shownBy);
      if (mode === 'typed') await typeAnswer('がっこう');
      else await answerChip().click();
      const attempt = await onlyAttempt();
      expect(
        attempt.help.some(
          (h) => h.reveals.includes('reading') && Number.isFinite(h.at) && h.at <= shownBy,
        ),
      ).toBe(true);
      expect(dueDecision(attempt)).toMatchObject({ write: true, rating: 1 });
    },
    40000,
  );

  it.each(['清', '清水'])(
    'reports and enrolls the displayed word 清水 when opened from %s',
    async (text) => {
      await page.evaluate(() => {
        const open = window.openWorld;
        window.enrollments = [];
        window.summaries = [];
        window.openWorld = (options) => {
          window.__KAIRO_HOOKS__.report = async (attempt) => {
            window.attempts.push(window.structuredClone(attempt));
            return window.attempts.length === 1
              ? { write: false, reason: 'no-schedule' }
              : { write: true, rating: 3 };
          };
          options.host.enrollItem = async (...args) => {
            window.enrollments.push(args);
            return true;
          };
          options.host.getSrsSummary = (...args) => {
            window.summaries.push(args);
            return 'in active learning';
          };
          return open(options);
        };
      });
      await start(text);
      expect(await page.locator('[data-el="s3-word"]').innerText()).toBe('清水');
      await typeAnswer('しみず');
      await action('enroll-srs').click();
      await page.waitForFunction(() => window.summaries.length > 0);
      const item = { kind: 'word', term: '清水', reading: 'しみず' };
      expect((await attempts()).map((row) => row.item)).toEqual([item, item]);
      expect(await page.evaluate(() => window.enrollments)).toEqual([
        ['word', '清水', '清水', 'しみず'],
      ]);
      expect(await page.evaluate(() => window.summaries)).toEqual([['word', '清水']]);
    },
    20000,
  );

  describe('Living World Add copy', () => {
    async function configureAddWorld({ writes = false, enroll = true, summary = '' } = {}) {
      await page.evaluate(
        ({ writes, enroll, summary }) => {
          const open = window.openWorld;
          window.addWorld = {
            enrollments: [],
            summaries: [],
            card: { started: null, srsWord: false, revlog: 0 },
          };
          window.openWorld = (options) => {
            window.__KAIRO_HOOKS__.report = async (attempt) => {
              window.attempts.push(window.structuredClone(attempt));
              if (writes && window.attempts.length > 1) return { write: true, rating: 3 };
              return {
                write: false,
                reason: 'no-schedule',
                line: 'This isn’t on your review schedule right now, so this answer is practice.',
              };
            };
            options.host.enrollItem = async (...args) => {
              window.addWorld.enrollments.push(args);
              if (!enroll) return false;
              window.addWorld.card.srsWord = writes;
              window.addWorld.card.revlog = writes ? 1 : 0;
              return true;
            };
            options.host.getSrsSummary = (...args) => {
              window.addWorld.summaries.push(args);
              return writes ? summary : '';
            };
            return open(options);
          };
        },
        { writes, enroll, summary },
      );
    }

    it('does not promise or claim a recorded review when Add only saves the card', async () => {
      await configureAddWorld({ writes: false, enroll: true });
      await start('晴天');
      await typeAnswer('せいてん');
      const enroll = action('enroll-srs');
      await enroll.waitFor({ state: 'visible' });
      expect(await page.locator('[data-el="s4-word"]').innerText()).toBe('晴天');
      const label = await enroll.innerText();
      const buttonClaim = /(?<!not\s)(?<!never\s)(?<!no\s)\b(?:record|grade|sync)\w*\b/i;
      expect.soft(label, label).not.toMatch(buttonClaim);
      await enroll.click();
      await enroll.waitFor({ state: 'hidden' });
      const badge = page.locator('[data-el="s4-fsrs-badge"]');
      const line = page.locator('[data-el="s4-fsrs-line"]');
      await badge.waitFor({ state: 'visible' });
      await line.waitFor({ state: 'visible' });
      const badgeText = await badge.innerText();
      const lineText = await line.innerText();
      const statusClaim =
        /(?<!not\s)(?<!never\s)(?<!no\s)(?<!no review was\s)(?<!no review\s)(?<!wasn['’]t\s)\b(?:graded|recorded|synced)\b/i;
      expect.soft(badgeText + ' ' + lineText, badgeText + ' ' + lineText).not.toMatch(statusClaim);
      const rows = await attempts();
      expect(rows).toHaveLength(2);
      expect(rows.map((row) => row.item)).toEqual([
        { kind: 'word', term: '晴天', reading: 'せいてん' },
        { kind: 'word', term: '晴天', reading: 'せいてん' },
      ]);
      expect(await page.evaluate(() => window.addWorld.enrollments)).toEqual([
        ['word', '晴天', '晴天', 'せいてん'],
      ]);
      expect(await page.evaluate(() => window.addWorld.card)).toEqual({
        started: null,
        srsWord: false,
        revlog: 0,
      });
      expect(label).toMatch(/add/i);
      expect(badgeText + ' ' + lineText).toMatch(/add|save|keep/i);
      expect(lineText.trim().length).toBeGreaterThan(0);
    }, 20000);

    it('confirms a review when the retry writes', async () => {
      await configureAddWorld({
        writes: true,
        enroll: true,
        summary: 'next review in 3 days',
      });
      await start('晴天');
      await typeAnswer('せいてん');
      const enroll = action('enroll-srs');
      await enroll.waitFor({ state: 'visible' });
      await enroll.click();
      await enroll.waitFor({ state: 'hidden' });
      await page.waitForFunction(() => window.attempts.length === 2);
      const badge = page.locator('[data-el="s4-fsrs-badge"]');
      const line = page.locator('[data-el="s4-fsrs-line"]');
      await badge.waitFor({ state: 'visible' });
      await line.waitFor({ state: 'visible' });
      const badgeText = await badge.innerText();
      const lineText = await line.innerText();
      expect(await attempts()).toHaveLength(2);
      expect(badgeText + ' ' + lineText).toMatch(/(?:graded|recorded)/i);
      expect(lineText).toContain('next review in 3 days');
    }, 20000);

    it('keeps a rejected Add retryable', async () => {
      await configureAddWorld({ writes: false, enroll: false });
      await start('晴天');
      await typeAnswer('せいてん');
      const enroll = action('enroll-srs');
      await enroll.waitFor({ state: 'visible' });
      await enroll.click();
      await expect.poll(() => enroll.isEnabled()).toBe(true);
      expect(await enroll.isVisible()).toBe(true);
      expect(await attempts()).toHaveLength(1);
      expect(await page.evaluate(() => window.addWorld.enrollments)).toEqual([
        ['word', '晴天', '晴天', 'せいてん'],
      ]);
      expect(await page.evaluate(() => window.addWorld.summaries)).toEqual([]);
      expect(await enroll.innerText()).toMatch(/retry|try again|could not|failed/i);
    }, 20000);
  });
});
