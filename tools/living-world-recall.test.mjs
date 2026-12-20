/* global window */
import { readFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { chromium } from 'playwright-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  plainReadingPrompt,
  resolveLivingEntry,
} from '../prototypes/corridor/living-world/lw-data.mjs';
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
  const hostSource = corridorDeclarations('corridor.js', [
    'inflateExampleToken',
    'sentenceRuby',
    'practiceExampleRows',
    'livingWorldHost',
  ]);
  const target = { b: '学校', s: '学校', r: 'がっこう', c: true };
  const readerPassage = {
    id: 'fixture',
    tokens: [{ b: '学校', s: '学校', c: true }, { s: 'へ' }, { s: '行く' }, { s: '。' }],
  };
  const bankRow = {
    en: 'I played at school yesterday.',
    late: 0,
    bank: true,
    tokens: [{ s: 'きのう' }, target, { s: 'で' }, { b: '遊ぶ', s: '遊んだ' }, { s: '。' }],
  };
  const D = { passages: [readerPassage], dict: { 学校: { r: 'がっこう', m: 'school' } } };

  function dictionaryWith() {
    return vm.runInNewContext(`${dictionarySource}\n({ findExamples });`, {
      D,
      learnerSourceLabel: () => 'synthetic',
      articleEnglish: () => '',
      bankExamplesFor: () => [bankRow],
    });
  }

  function hostWith(rows) {
    return vm.runInNewContext(`${hostSource}\nlivingWorldHost();`, {
      D: { ...D, exampleBank: new Map([['学校', rows]]) },
      tx: (_ja, en) => en,
    });
  }

  const dictionary = dictionaryWith();
  const go = {
    ...readerPassage,
    bank: true,
    late: 0,
    en: 'I go to school.',
    tokens: [target, ...readerPassage.tokens.slice(1)],
  };

  it('uses two exact translated sentences for warm and cold practice, ignoring an unverified reader hit', () => {
    const first = hostWith([readerPassage, bankRow, go]);
    expect(first.findExamples('学校')).toEqual([
      // A complete 9–26 character sentence ranks ahead of a shorter one.
      {
        ja: 'きのう学校で遊んだ。',
        en: 'I played at school yesterday.',
        ruby: 'きのう{TARGET}で遊んだ。',
      },
      { ja: '学校へ行く。', en: 'I go to school.', ruby: '{TARGET}へ行く。' },
    ]);
    const { wordSpec } = resolveLivingEntry('学校', first);
    expect(wordSpec).toMatchObject({
      warmPassage: 'きのう学校で遊んだ。',
      warmEnglish: 'I played at school yesterday.',
      coldPassage: '学校へ行く。',
      coldEnglish: 'I go to school.',
    });
    expect(hostWith([readerPassage, bankRow]).findExamples('学校')).toEqual([
      {
        ja: 'きのう学校で遊んだ。',
        en: 'I played at school yesterday.',
        ruby: 'きのう{TARGET}で遊んだ。',
      },
    ]);
  });

  it('returns both tokenized rows from the dictionary', () => {
    const rows = dictionary.findExamples('学校');
    expect(rows.map((row) => row.tokens.map((token) => token.s).join(''))).toEqual([
      '学校へ行く。',
      'きのう学校で遊んだ。',
    ]);
    expect(rows[0].passage).toBe('fixture');
    expect(rows[0].en).toBe('');
    expect(rows[1].en).toBe(bankRow.en);
  });

  it('retains the sentences from object and tuple input with evidence, never treating raw text alone as proof', () => {
    const objectRow = { ja: '学校へ行く。', english: 'I go to school.' };
    const tupleRow = [
      [
        ['学校', '学校', 'がっこう', 1, '名詞', [['学校', 'がっこう']]],
        ['で', 'で', 'で', 0, '助詞', [['で']]],
        ['遊んだ', '遊ぶ', 'あそんだ', 1, '動詞', [['遊', 'あそ'], ['んだ']]],
        ['。', '。', '', 0, '補助記号', [['。']]],
      ],
      'I played at school.',
    ];
    expect(hostWith([objectRow, tupleRow]).findExamples('学校')).toEqual([]);
    const inflate = vm.runInNewContext(`${hostSource}\ninflateExampleToken`);
    const attested = hostWith([
      { ...objectRow, ...go, en: objectRow.english },
      { bank: true, late: 0, tokens: tupleRow[0].map(inflate), en: tupleRow[1] },
    ]);
    expect(attested.findExamples('学校')).toEqual([
      { ja: '学校へ行く。', en: 'I go to school.', ruby: '{TARGET}へ行く。' },
      {
        ja: '学校で遊んだ。',
        en: 'I played at school.',
        ruby: '{TARGET}で<ruby>遊<rt>あそ</rt></ruby>んだ。',
      },
    ]);
  });

  it('filters overlong sentences before sorting and limiting', () => {
    const short = '学校へ行く。';
    const ja46 = '学校' + 'あ'.repeat(43) + '。';
    const ja47 = '学校' + 'い'.repeat(44) + '。';
    const row = (ja, en) => ({ ...go, tokens: [target, { s: ja.slice(2) }], en });
    const usable = hostWith([
      row(ja46, 'forty-six'),
      row(ja47, 'forty-seven'),
      row(short, 'short'),
    ]);
    const first = { ja: short, en: 'short', ruby: '{TARGET}へ行く。' };
    expect(usable.findExamples('学校', 3)).toEqual([
      first,
      { ja: ja46, en: 'forty-six', ruby: '{TARGET}' + ja46.slice(2) },
    ]);
    expect(usable.findExamples('学校', 1)).toEqual([first]);
  });

  it('refuses wrong words, wrong readings, missing translations, news and screened material before any cap', () => {
    const rejected = [
      { ...go, bank: false },
      { ...go, en: '' },
      { ...go, late: 1 },
      { ...go, late: 2 },
      { ...go, late: 4 },
      { ...go, grim: true },
      ...[{ r: 'がくこう' }, { s: 'がっこう' }, { b: '学校外' }, { c: false }].map((change) => ({
        ...go,
        tokens: [{ ...target, ...change }, ...go.tokens.slice(1)],
      })),
    ];
    for (const row of rejected) expect(hostWith([row]).findExamples('学校')).toEqual([]);
    expect(hostWith([...rejected, bankRow]).findExamples('学校', 1)).toEqual([
      {
        ja: 'きのう学校で遊んだ。',
        en: 'I played at school yesterday.',
        ruby: 'きのう{TARGET}で遊んだ。',
      },
    ]);
  });
});

describe('Living World recall example guard', () => {
  const shippedRow = (shard, index) => {
    const [tokens, en] = JSON.parse(
      readFileSync(
        new URL(
          '../prototypes/corridor/data/proprietary_safe/examples/s-' + shard + '.json',
          import.meta.url,
        ),
        'utf8',
      ),
    )[index];
    return { ja: tokens.map((token) => token[0]).join(''), en };
  };

  const hostFor = (term, reading, examples) => ({
    getKanji: (ch) => (ch === '丑' ? { on: ['チュウ'], kun: ['うし'], m: 'ox' } : null),
    getWord: (word) => (word === term ? { reading } : null),
    findExamples: () => examples,
  });

  const clean = { ja: '今日は静かに本を読む。', en: 'I read quietly today.' };

  it.each([
    ['拙速', 'せっそく', 'せっそく', 19, 1812],
    ['短波', 'たんぱ', 'たんぱ', 18, 101],
    ['双葉', 'ふたば', 'フタバ', 19, 863],
    ['丑', 'うし', 'うし', 17, 1398],
  ])('hides the accepted kana reading of %s at recall', (term, reading, printed, shard, index) => {
    const row = shippedRow(shard, index);
    expect(row.ja).toContain(term);
    expect(row.ja).toContain(printed);
    const entry = resolveLivingEntry(term, hostFor(term, reading, [row]));
    expect(entry.term).toBe(term);
    if (term === '丑') expect(entry.kind).toBe('kanji');
    expect(answers(entry).has(normalizeReadingAnswer(printed))).toBe(true);
    const generic = resolveLivingEntry(term, hostFor(term, reading, []));
    expect(entry.wordSpec.coldPassage).toBe(generic.wordSpec.coldPassage);
    expect(entry.wordSpec.coldEnglish).toBe(generic.wordSpec.coldEnglish);
    const second = resolveLivingEntry(term, hostFor(term, reading, [clean, row]));
    expect(normalizeReadingAnswer(second.wordSpec.coldPassage)).not.toContain(
      normalizeReadingAnswer(reading),
    );
  });

  it('hides an accepted romaji answer from the English line', () => {
    const row = shippedRow(16, 356);
    expect(row.ja).toContain('物産');
    expect(row.en).toContain('Bussan');
    const entry = resolveLivingEntry('物産', hostFor('物産', 'ぶっさん', [row]));
    expect(entry.term).toBe('物産');
    expect(answers(entry).has(normalizeReadingAnswer('Bussan'))).toBe(true);
    expect(entry.wordSpec.coldEnglish).not.toMatch(/\bBussan\b/i);
  });

  it('keeps an ordinary sentence at recall', () => {
    const row = { ja: '学校へ行く。', en: 'I go to school.' };
    const entry = resolveLivingEntry('学校', hostFor('学校', 'がっこう', [row]));
    expect(entry.wordSpec.warmPassage).toBe(row.ja);
    expect(entry.wordSpec.warmEnglish).toBe(row.en);
    expect(entry.wordSpec.coldPassage).toBe(row.ja);
    expect(entry.wordSpec.coldEnglish).toBe(row.en);
  });

  it('leaves step 2 untouched', () => {
    const haste = shippedRow(19, 1812);
    const trade = shippedRow(16, 356);
    const hasteEntry = resolveLivingEntry('拙速', hostFor('拙速', 'せっそく', [haste]));
    expect(hasteEntry.wordSpec.warmPassage).toBe(haste.ja);
    expect(hasteEntry.wordSpec.warmPassage).toContain('せっそく');
    const tradeEntry = resolveLivingEntry('物産', hostFor('物産', 'ぶっさん', [trade]));
    expect(tradeEntry.wordSpec.warmEnglish).toBe(trade.en);
    expect(tradeEntry.wordSpec.warmEnglish).toContain('Bussan');
  });

  it('uses the next clean sentence at recall', () => {
    const leak = shippedRow(19, 1812);
    const next = { ja: '拙速は仕事の質を下げる。', en: 'Haste lowers the quality of work.' };
    const entry = resolveLivingEntry('拙速', hostFor('拙速', 'せっそく', [leak, next]));
    expect(entry.wordSpec.warmPassage).toBe(leak.ja);
    expect(entry.wordSpec.coldPassage).toBe(next.ja);
    expect(entry.wordSpec.coldEnglish).toBe(next.en);
  });

  it('keeps a bare word as the prompt without examples or sentence credit', () => {
    const entry = resolveLivingEntry('拙速', hostFor('拙速', 'せっそく', []));
    expect(entry.wordSpec.warmPassage).toBe('拙速');
    expect(entry.wordSpec.coldPassage).toBe('拙速');
    expect(plainReadingPrompt(entry, {})).toEqual({ text: '拙速', proof: null });
    expect(entry.wordSpec.coldEnglish).toBe('Read 拙速 directly from plain ink.');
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
// Each of these drives the page in a browser: 20 s held on a hosted test machine and was crossed on a loaded one
// (20.4 s, 2026-12-21). The longer walks below allow 60 s: on a slow hosted machine every test here took about 1.4
// times as long as on a normal one, and a 30 s walk was crossed at 30.4 s while a 40 s one reached 37.8 s.
const PLAIN_RECALL_MS = 45_000;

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
  }, 60_000);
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
      const speech =
        /^\/modules\/nihongo-speech\/(?:audio\/(?:speech-queue|speech-text)|schema\/event)\.mjs$/.test(
          url.pathname,
        );
      if (
        !speech &&
        !/^\/(?:living-world|modules)\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:mjs|css)$/.test(url.pathname)
      )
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
  }, 60_000);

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
            findReadingDistractors: () => ['がくゆう', 'いっこう', 'がくどう'],
            readingLines: (entry) =>
              entry.term === '学校'
                ? [
                    { text: '学校へ行く。', english: 'I go to school.', proof: {} },
                    {
                      text: 'きのう学校で遊んだ。',
                      english: 'I played at school yesterday.',
                      proof: {},
                    },
                  ]
                : [],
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
    // A built character advances by itself after 1.5 seconds. A character shown whole waits for Continue.
    await action('s1-next').or(action('s2-next')).first().waitFor({ state: 'visible' });
    if (
      (await action('s1-next').isVisible()) &&
      !(await page.locator('[data-el="s1-choices"] button').count())
    )
      await action('s1-next').click();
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
    expect(await page.locator('[data-el="s3-pass"]').innerText()).toBe('きのう学校で遊んだ。');
    expect(await page.locator('[data-spanel="3"] rt').count()).toBe(0);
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

  async function openSheetChoice({ pending = false } = {}) {
    await page.evaluate(async (defer) => {
      window.attempts = [];
      window.enrollments = [];
      window.bindings = [];
      window.__KAIRO_HOOKS__ = {
        report: async (e, binding) => {
          window.attempts.push(window.structuredClone(e));
          window.bindings.push(binding);
          return { write: false, reason: 'no-schedule' };
        },
      };
      const choice = {
        id: '空',
        term: '空',
        seq: '31',
        reading: 'から',
        meaning: 'emptiness',
        epoch: 8,
        identity: { kind: 'seq', seq: '31', reading: 'から' },
      };
      const records = {
        空: {
          c: '空',
          rad: 116,
          radChar: '穴',
          on: ['クウ'],
          kun: ['そら'],
          m: 'Sky',
          parts: ['穴', '工'],
        },
        究: {
          c: '究',
          rad: 116,
          radChar: '穴',
          on: ['キュウ'],
          kun: ['きわ.める'],
          m: 'Research',
          parts: ['穴', '九'],
        },
      };
      await window.openWorld({
        text: '空',
        word: choice,
        host: {
          getKanji: (c) => records[c] || null,
          getWord: () => ({ reading: 'そら', meaning: 'sky' }),
          findRadicalSiblings: (_r, c) => [{ char: c === '空' ? '究' : '空' }],
          enrollItem: async (...args) => {
            window.enrollments.push(args);
            if (!defer) return true;
            return new Promise((resolve) => {
              window.completeSheetKeep = resolve;
            });
          },
        },
      });
    }, pending);
  }
  async function openPlain() {
    const room = page.locator('dialog.lw-dialog[open]');
    await room.locator('button.lw-tab[data-view="master"]').click();
    await room.locator('button[data-step="3"]').click();
    await input().waitFor({ state: 'visible' });
  }
  it('keeps the selected word after a family visit and Back, through both shared reports and Add', async () => {
    await openSheetChoice();
    const room = page.locator('dialog.lw-dialog[open]');
    await room.locator('.lw-fam-btn').filter({ hasText: '究' }).click();
    await room.locator('[data-act="back"]').click();
    await openPlain();
    expect(await room.locator('[data-el="s3-word"]').innerText()).toBe('空');
    expect(await room.locator('[data-el="s3-pass"]').innerText()).toBe('空');
    expect(await room.locator('[data-spanel="3"]').innerText()).not.toMatch(
      /emptiness|から|そら|sky/i,
    );
    expect(await room.locator('[data-el="s3-chips"] button').count()).toBe(0);
    await typeAnswer('そら');
    expect(await attempts()).toEqual([]);
    await typeAnswer('から');
    expect(await room.locator('[data-el="s4-example"]').isVisible()).toBe(false);
    await action('enroll-srs').click();
    await page.waitForFunction(() => window.attempts.length === 2);
    const expected = { kind: 'word', term: '空', reading: 'から', seq: '31' };
    expect((await attempts()).map((e) => e.item)).toEqual([expected, expected]);
    const log = await page.evaluate(() => ({
      bindings: window.bindings,
      adds: window.enrollments,
    }));
    expect(log.adds).toHaveLength(1);
    expect(log.adds[0].slice(0, 4)).toEqual(['word', '空', '空', 'から']);
    expect(log.adds[0][4]).toMatchObject({ id: '空', seq: '31', reading: 'から' });
    for (const b of log.bindings)
      expect(b).toMatchObject({ epoch: 8, livingWord: { id: '空', seq: '31' } });
  }, 60_000);
  it('an Add finishing after a different character was answered cannot submit that new answer again', async () => {
    await openSheetChoice({ pending: true });
    await openPlain();
    await typeAnswer('から');
    await action('enroll-srs').click();
    await page.waitForFunction(() => typeof window.completeSheetKeep === 'function');
    const room = page.locator('dialog.lw-dialog[open]');
    await room.locator('button.lw-tab[data-view="craft"]').click();
    await room.locator('.lw-fam-btn').filter({ hasText: '究' }).click();
    await openPlain();
    await typeAnswer('きゅう');
    await room.locator('[data-el="s4-summary"]').filter({ hasText: '究' }).waitFor();
    await page.evaluate(async () => {
      window.completeSheetKeep(true);
      await new Promise((resolve) =>
        window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)),
      );
    });
    expect((await attempts()).map((e) => e.item)).toEqual([
      { kind: 'word', term: '空', reading: 'から', seq: '31' },
      { kind: 'kanji', literal: '究' },
    ]);
    expect(await action('enroll-srs').innerText()).toContain('究');
  }, 60_000);

  it(
    'cannot judge or schedule a word without a whole-word reading',
    async () => {
      await start('学校外');
      // A missing reading may leave practice unavailable. If the input remains,
      // trying the first kanji must never complete or report a review.
      if ((await input().isVisible()) && (await input().isEditable())) await typeAnswer('まな');
      expect(await attempts()).toEqual([]);
      expect(await page.locator('[data-el="s4-summary"]').isVisible()).toBe(false);
    },
    PLAIN_RECALL_MS,
  );

  it('never reports the first kanji reading as a correct word', async () => {
    await start();
    for (const partial of ['がく', 'まなぶ', 'まな']) {
      await typeAnswer(partial);
      expect(await attempts()).toEqual([]);
      expect(await input().isEnabled()).toBe(true);
    }
  }, 60_000);

  it('shows the question and its own English only once that reading is correct', async () => {
    await start();
    const answer = page.locator('[data-el="s4-example"]');
    const question = await page.locator('[data-el="s3-pass"]').innerText();
    await typeAnswer('がく');
    expect(await page.locator('dialog.lw-dialog').textContent()).not.toContain(
      'I played at school yesterday.',
    );
    expect(await attempts()).toEqual([]);
    await typeAnswer('がっこう');
    expect(await answer.isVisible()).toBe(true);
    expect(await answer.locator('[lang=ja]').first().innerText()).toBe(question);
    expect(await answer.locator('[lang=en]').innerText()).toBe('I played at school yesterday.');
    expect(JSON.stringify(await onlyAttempt())).not.toMatch(/played at school|きのう学校/);
    await action('to-craft').click();
    await action('to-master').click();
    await page.locator('button[data-step="3"]').click();
    expect(await answer.isVisible()).toBe(false);
    expect(await answer.textContent()).not.toContain('I played at school yesterday.');
    expect(await page.locator('[data-el="s4-reading"]').textContent()).toBe('');
  }, 60_000);

  it(
    'still grants successful credit for genuinely uncued recall',
    async () => {
      await start();
      expect(await page.locator('[data-el="s3-chips"] button:visible').count()).toBe(0);
      await typeAnswer('がっこう');
      const attempt = await onlyAttempt();
      expect(attempt.help).toEqual([]);
      const result = dueDecision(attempt);
      expect(result.write).toBe(true);
      expect(result.rating).toBeGreaterThan(1);
    },
    PLAIN_RECALL_MS,
  );

  it.each(['typed', 'clicked'])(
    'counts seeing choices before a %s answer as a reading reveal',
    async (mode) => {
      await start();
      expect(await answerChip().isVisible()).toBe(false);
      await action('s3-choices').click();
      await answerChip().waitFor({ state: 'visible' });
      expect(await page.locator('[data-el="s3-chips"] button:visible').count()).toBe(4);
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
    60_000,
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
    PLAIN_RECALL_MS,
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
      expect(await page.locator('[data-el="s4-reading"]').innerText()).toBe('せいてん');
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
    }, 60_000);

    it('does not call an already-started card “not started” after Add', async () => {
      const started = Date.UTC(2026, 10, 8, 12);
      await configureAddWorld({ writes: false, enroll: true });
      await page.evaluate((value) => {
        window.addWorld.card.started = value;
      }, started);
      await start('晴天');
      await typeAnswer('せいてん');
      const enroll = action('enroll-srs');
      await enroll.waitFor({ state: 'visible' });
      await enroll.click();
      await enroll.waitFor({ state: 'hidden' });
      const line = page.locator('[data-el="s4-fsrs-line"]');
      await line.waitFor({ state: 'visible' });
      const lineText = await line.innerText();
      expect(await page.evaluate(() => window.addWorld.card.started)).toBe(started);
      expect(await page.evaluate(() => window.addWorld.enrollments)).toEqual([
        ['word', '晴天', '晴天', 'せいてん'],
      ]);
      expect(lineText.trim().length).toBeGreaterThan(0);
      expect(lineText).not.toMatch(/not been started/i);
    }, 60_000);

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
    }, 60_000);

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
    }, 60_000);
  });
});
