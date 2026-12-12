/* global window */
import { readFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { chromium } from 'playwright-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { resolveLivingEntry } from '../prototypes/corridor/living-world/lw-data.mjs';
import { normalizeReadingAnswer } from '../prototypes/corridor/modules/romaji-kana.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';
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

describe('Living World example sentences', () => {
  const dictionarySource = corridorDeclarations('modules/dictionary.mjs', ['findExamples']);
  const hostSource = corridorDeclarations('corridor.js', ['livingWorldHost']);
  const readerPassage = {
    id: 'fixture',
    tokens: [{ b: '学校', s: '学校', c: true }, { s: 'へ' }, { s: '行く' }, { s: '。' }],
  };
  const bankRow = {
    en: 'I played at school yesterday.',
    tokens: [
      { s: 'きのう' },
      { b: '学校', s: '学校', c: true },
      { s: 'で' },
      { b: '遊ぶ', s: '遊んだ' },
      { s: '。' },
    ],
  };
  const D = { passages: [readerPassage], dict: { 学校: { r: 'がっこう', m: 'school' } } };

  function dictionaryWith() {
    return vm.runInNewContext(`${dictionarySource}\n({ findExamples });`, {
      D,
      learnerSourceLabel: () => 'synthetic',
      bankExamplesFor: () => [bankRow],
    });
  }

  function hostWith(findExamples) {
    return vm.runInNewContext(`${hostSource}\nlivingWorldHost();`, { D, findExamples });
  }

  const dictionary = dictionaryWith();

  it('preserves reader and bank sentences in warm and cold practice', () => {
    const actualHost = hostWith(dictionary.findExamples);
    expect(actualHost.findExamples('学校')).toEqual([
      { ja: '学校へ行く。', en: '' },
      { ja: 'きのう学校で遊んだ。', en: 'I played at school yesterday.' },
    ]);
    const { wordSpec } = resolveLivingEntry('学校', actualHost);
    expect(wordSpec).toMatchObject({
      warmPassage: '学校へ行く。',
      coldPassage: 'きのう学校で遊んだ。',
      coldEnglish: 'I played at school yesterday.',
    });
  });

  it('returns both tokenized rows from the dictionary', () => {
    const rows = dictionary.findExamples('学校');
    expect(rows.map((row) => row.tokens.map((token) => token.s).join(''))).toEqual([
      '学校へ行く。',
      'きのう学校で遊んだ。',
    ]);
    expect(rows[0].passage).toBe('fixture');
  });

  it('keeps legacy object and tuple examples', () => {
    const objectRow = { ja: '学校へ行く。', english: 'I go to school.' };
    const tupleRow = [
      [
        ['学校', '学校'],
        ['で', 'で'],
        ['遊んだ', '遊ぶ'],
        ['。', '。'],
      ],
      'I played at school.',
    ];
    const legacyHost = hostWith(() => [objectRow, tupleRow]);
    expect(legacyHost.findExamples('学校')).toEqual([
      { ja: '学校へ行く。', en: 'I go to school.' },
      { ja: '学校で遊んだ。', en: 'I played at school.' },
    ]);
  });

  it('filters overlong sentences before sorting and limiting', () => {
    const short = '学校へ行く。';
    const ja46 = 'あ'.repeat(45) + '。';
    const ja47 = 'い'.repeat(46) + '。';
    const legacyHost = hostWith(() => [
      { ja: ja46, en: 'forty-six' },
      { ja: ja47, en: 'forty-seven' },
      { ja: short, en: 'short' },
    ]);
    expect(legacyHost.findExamples('学校', 3)).toEqual([
      { ja: short, en: 'short' },
      { ja: ja46, en: 'forty-six' },
    ]);
    expect(legacyHost.findExamples('学校', 1)).toEqual([{ ja: short, en: 'short' }]);
  });
});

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
  }, 20000);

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
    20000,
  );
});
